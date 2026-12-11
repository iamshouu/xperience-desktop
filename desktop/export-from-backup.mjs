import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [backupDirectory, pgRestore, email, output] = process.argv.slice(2)
if (!backupDirectory || !pgRestore || !email || !output?.endsWith('.xperience')) {
  throw new Error('Usage: node desktop/export-from-backup.mjs BACKUP_DIR PG_RESTORE ACCOUNT_EMAIL NEW_ARCHIVE.xperience')
}

const dumpPath = 'database/xperience-postgres.dump'
const inventoryPath = 'storage-inventory.json'
const maxArchiveBytes = 256 * 1024 * 1024
const maxAttachmentBytes = 50 * 1024 * 1024
const storageReference = /(?:storage:\/\/card-images\/|https?:\/\/[^"'()\s<>]+\/storage\/v1\/object\/(?:public|sign|authenticated)\/card-images\/)([^"'()\s<>\\?#]+)(?:[?#][^"'()\s<>\\]*)?/gi
const checksums = new Map(readFileSync(join(backupDirectory, 'SHA256SUMS.txt'), 'utf8')
  .split(/\r?\n/).filter(Boolean).map(line => [line.slice(66), line.slice(0, 64)]))

function verifiedFile(path) {
  const expected = checksums.get(path)
  if (!expected || path.split('/').some(part => !part || part === '.' || part === '..' || /[\\:\0]/.test(part))) {
    throw new Error('A file is missing from the backup manifest or has an invalid path')
  }
  const file = readFileSync(join(backupDirectory, path))
  if (createHash('sha256').update(file).digest('hex') !== expected.toLowerCase()) {
    throw new Error('A backup file did not match its checksum')
  }
  return file
}

function decodeCopyField(value) {
  if (value === '\\N') return null
  const control = { b: '\b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v' }
  return value.replace(/\\(x[0-9a-f]{1,2}|[0-7]{1,3}|.)/gi, (_escape, code) => {
    if (Object.hasOwn(control, code)) return control[code]
    if (/^x[0-9a-f]+$/i.test(code)) return String.fromCharCode(parseInt(code.slice(1), 16))
    if (/^[0-7]+$/.test(code)) return String.fromCharCode(parseInt(code, 8))
    return code
  })
}

function rows(schema, table) {
  const sql = execFileSync(pgRestore, [
    '--data-only', '--schema', schema, '--table', table, '--file', '-', join(backupDirectory, dumpPath),
  ], { encoding: 'utf8', maxBuffer: 128 * 1024 * 1024, windowsHide: true })
  if (!/^SET client_encoding = 'UTF8';/m.test(sql)) throw new Error('Unsupported dump encoding')
  const header = new RegExp(`^COPY ${schema}\\.${table} \\(([^)]+)\\) FROM stdin;\\r?\\n`, 'm').exec(sql)
  if (!header) throw new Error(`Could not find ${schema}.${table} in the dump`)
  const columns = header[1].split(', ')
  const block = sql.slice(header.index + header[0].length).split(/^\\\.\r?$/m)
  if (block.length !== 2) throw new Error(`Invalid COPY block for ${schema}.${table}`)
  const data = block[0].replace(/\r?\n$/, '')
  return data ? data.split(/\r?\n/).map(line => {
    const values = line.split('\t').map(decodeCopyField)
    if (values.length !== columns.length) throw new Error(`Invalid row in ${schema}.${table}`)
    return Object.fromEntries(columns.map((column, index) => [column, values[index]]))
  }) : []
}

verifiedFile(dumpPath)
const owner = rows('auth', 'users').filter(row => row.email?.toLowerCase() === email.toLowerCase() && !row.deleted_at)
if (owner.length !== 1) throw new Error('The active user did not match exactly one account in the backup')
const { id: source } = owner[0]
const inventory = JSON.parse(verifiedFile(inventoryPath).toString('utf8').replace(/^\uFEFF/, ''))
const files = inventory.filter(item => item.name.startsWith(`${source}/`))
const available = new Set(files.map(item => item.name))
if (available.size !== files.length) throw new Error('Duplicate Storage object in the backup')
let missingReferences = 0
let foreignReferences = 0

function localize(value) {
  if (typeof value === 'string') return value.replace(storageReference, (reference, encoded) => {
    let path
    try { path = decodeURIComponent(encoded) } catch { path = encoded }
    if (!path.startsWith(`${source}/`)) { foreignReferences++; return reference }
    if (!available.has(path)) missingReferences++
    return `storage://card-images/${path.split('/').map(encodeURIComponent).join('/')}`
  })
  if (Array.isArray(value)) return value.map(localize)
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, localize(item)]))
  return value
}

const documents = rows('public', 'documents').filter(row => row.user_id === source)
  .map(({ collection, id, data, updated_at, created_at }) => ({ collection, id, data: localize(JSON.parse(data)), updated_at, created_at }))
const profile = rows('public', 'profiles').find(row => row.id === source)
if (profile) {
  const { email, display_name, photo_url, created_at } = profile
  documents.push({ collection: 'legacyMetadata', id: 'profile', data: localize({ email, display_name, photo_url, created_at }) })
}
if (new Set(documents.map(row => JSON.stringify([row.collection, row.id]))).size !== documents.length) throw new Error('Duplicate document ID in the backup')
if (files.reduce((sum, item) => sum + Math.ceil(Number(item.bytes) / 3) * 4, 0) > maxArchiveBytes) {
  throw new Error('This archive exceeds the desktop import size limit')
}

const media = files.map(item => {
  const rootPath = `storage/${item.name}`
  const path = checksums.has(rootPath) ? rootPath : `storage/card-images/${item.name}`
  const data = verifiedFile(path)
  if (!data.length || data.length !== Number(item.bytes) || data.length > maxAttachmentBytes) throw new Error('Unsupported or invalid attachment size')
  return { path: item.name, mime: item.mime, base64: data.toString('base64') }
})
const payload = JSON.stringify({ format: 'xperience-workspace', version: 1, source, documents, media })
if (Buffer.byteLength(payload) > maxArchiveBytes) throw new Error('This archive exceeds the desktop import size limit')
writeFileSync(output, payload, { flag: 'wx', mode: 0o600 })

const collections = Object.fromEntries([...new Set(documents.map(row => row.collection))].sort()
  .map(collection => [collection, documents.filter(row => row.collection === collection).length]))
console.log(JSON.stringify({ records: documents.length, collections, attachments: media.length, missingReferences, foreignReferences }))
