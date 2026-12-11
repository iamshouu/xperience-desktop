const { DatabaseSync } = require('node:sqlite')
const { randomUUID } = require('node:crypto')

const MAX_MEDIA_BYTES = 50 * 1024 * 1024
const MEDIA_TYPES = new Set(['image/webp', 'image/png', 'image/jpeg', 'image/gif', 'image/avif', 'video/mp4', 'video/webm'])

function key(value, maxLength) {
  if (typeof value !== 'string' || value.length === 0 || value.length > maxLength || value.includes('\0')) {
    throw new Error('Invalid record key')
  }
  return value
}

function documentData(value) {
  if (!value || Array.isArray(value) || typeof value !== 'object') throw new Error('Invalid document')
  return JSON.stringify(value)
}

function openWorkspace(filename) {
  const db = new DatabaseSync(filename)
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = FULL;
    CREATE TABLE IF NOT EXISTS documents (
      collection TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL,
      PRIMARY KEY (collection, id)
    );
    CREATE TABLE IF NOT EXISTS media (path TEXT PRIMARY KEY, mime TEXT NOT NULL, bytes BLOB NOT NULL);
    CREATE TABLE IF NOT EXISTS migration_source (id TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS document_origin (
      collection TEXT NOT NULL, id TEXT NOT NULL, updated_at TEXT NOT NULL,
      PRIMARY KEY (collection, id)
    );
  `)

  const list = db.prepare('SELECT id, data FROM documents WHERE collection = ? ORDER BY id')
  const read = db.prepare('SELECT data FROM documents WHERE collection = ? AND id = ?')
  const write = db.prepare('INSERT INTO documents VALUES (?, ?, ?) ON CONFLICT (collection, id) DO UPDATE SET data = excluded.data')
  const remove = db.prepare('DELETE FROM documents WHERE collection = ? AND id = ?')
  const media = db.prepare('SELECT mime, bytes FROM media WHERE path = ?')
  const insertMedia = db.prepare('INSERT INTO media VALUES (?, ?, ?)')

  function transaction(action) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = action()
      db.exec('COMMIT')
      return result
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }

  function saveMedia(path, mime, bytes) {
    if (!MEDIA_TYPES.has(mime) || !(bytes instanceof Uint8Array) || bytes.length === 0 || bytes.length > MAX_MEDIA_BYTES) {
      throw new Error('Unsupported or invalid attachment')
    }
    insertMedia.run(key(path, 1024), mime, bytes)
  }

  return {
    close: () => db.close(),
    list: collection => list.all(key(collection, 80)).map(row => ({ ...JSON.parse(row.data), id: row.id })),
    upsert(collection, id, patch) {
      key(collection, 80)
      key(id, 240)
      documentData(patch)
      const current = read.get(collection, id)
      write.run(collection, id, documentData({ ...(current ? JSON.parse(current.data) : {}), ...patch }))
    },
    remove: (collection, id) => { remove.run(key(collection, 80), key(id, 240)) },
    removeWhere(collection, field, value) {
      transaction(() => {
        for (const row of list.all(key(collection, 80))) {
          const data = JSON.parse(row.data)
          if (data[field] != null && String(data[field]) === value) remove.run(collection, row.id)
        }
      })
    },
    clear: collection => { db.prepare('DELETE FROM documents WHERE collection = ?').run(key(collection, 80)) },
    clearAll: () => db.exec('DELETE FROM documents'),
    deleteTradingPlan(id) {
      transaction(() => {
        if (remove.run('tradingPlans', key(id, 240)).changes !== 1) throw new Error('trading-plan-not-found')
        for (const row of list.all('trades')) {
          const data = JSON.parse(row.data)
          if (data.planId === id) write.run('trades', row.id, JSON.stringify({ ...data, planId: null }))
        }
      })
    },
    media: path => media.get(key(path, 1024)),
    saveMedia,
    importArchive(archive) {
      if (archive?.format !== 'xperience-workspace' || archive.version !== 1 || !Array.isArray(archive.documents) || !Array.isArray(archive.media)) {
        throw new Error('Unsupported Xperience archive')
      }
      return transaction(() => {
        const source = key(archive.source, 240)
        const previous = db.prepare('SELECT id FROM migration_source LIMIT 1').get()
        if (previous && previous.id !== source) throw new Error('This archive belongs to a different workspace')
        db.prepare('INSERT OR IGNORE INTO migration_source VALUES (?)').run(source)
        let inserted = 0
        for (const row of archive.documents) {
          const collection = key(row.collection, 80)
          const id = key(row.id, 240)
          const data = documentData(row.data)
          if (read.get(collection, id)) continue
          write.run(collection, id, data)
          if (typeof row.updated_at === 'string') {
            db.prepare('INSERT OR REPLACE INTO document_origin VALUES (?, ?, ?)').run(collection, id, row.updated_at)
          }
          inserted += 1
        }
        for (const item of archive.media) {
          const path = key(item.path, 1024)
          if (typeof item.base64 !== 'string' || item.base64.length > Math.ceil(MAX_MEDIA_BYTES / 3) * 4) {
            throw new Error('Invalid attachment payload')
          }
          const bytes = Buffer.from(item.base64, 'base64')
          if (bytes.toString('base64') !== item.base64) throw new Error('Invalid attachment encoding')
          const current = media.get(path)
          if (current && (current.mime !== item.mime || !Buffer.from(current.bytes).equals(bytes))) {
            throw new Error('Attachment conflicts with the local workspace')
          }
          if (!current) saveMedia(path, item.mime, bytes)
        }
        return { documents: archive.documents.length, inserted, media: archive.media.length }
      })
    },
    exportArchive() {
      return transaction(() => {
        const source = db.prepare('SELECT id FROM migration_source LIMIT 1').get()
        const id = source?.id ?? randomUUID()
        return {
          format: 'xperience-workspace', version: 1, source: id,
          documents: db.prepare(`
            SELECT d.collection, d.id, d.data, o.updated_at FROM documents d LEFT JOIN document_origin o
            USING (collection, id) ORDER BY d.collection, d.id
          `).all().map(row => ({ ...row, data: JSON.parse(row.data) })),
          media: db.prepare('SELECT path, mime, bytes FROM media ORDER BY path').all()
            .map(row => ({ path: row.path, mime: row.mime, base64: Buffer.from(row.bytes).toString('base64') })),
        }
      })
    },
  }
}

module.exports = { openWorkspace }
