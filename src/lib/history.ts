import { readSensitiveCache, removeSensitiveCache, writeSensitiveCache } from './authPersistence'

const PREFIX = 'x-perience.history.v2.'
const LEGACY_PREFIX = 'x-perience.history.'
const CAP = 40

function scopedStorageKey(key: string, ownerId: string | null | undefined): string | null {
  const owner = ownerId?.trim()
  if (!owner) return null
  return `${PREFIX}${encodeURIComponent(owner)}.${encodeURIComponent(key)}`
}

function read(key: string, ownerId: string | null | undefined): string[] {
  const storageKey = scopedStorageKey(key, ownerId)
  if (!storageKey) return []
  try {
    const raw = readSensitiveCache(storageKey)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((t): t is string => typeof t === 'string') : []
  } catch {
    return []
  }
}

function write(key: string, ownerId: string | null | undefined, list: string[]) {
  const storageKey = scopedStorageKey(key, ownerId)
  if (!storageKey) return
  writeSensitiveCache(storageKey, JSON.stringify(list.slice(0, CAP)))
}

export function discardLegacyHistory(key: string): void {
  removeSensitiveCache(LEGACY_PREFIX + key)
}

export function getHistory(key: string, ownerId: string | null | undefined): string[] {
  return read(key, ownerId)
}

export function remember(key: string, raw: string, ownerId: string | null | undefined) {
  const v = raw.trim()
  if (!v) return
  const list = read(key, ownerId).filter((t) => t.toLowerCase() !== v.toLowerCase())
  write(key, ownerId, [v, ...list])
}

export function forget(key: string, value: string, ownerId: string | null | undefined) {
  write(
    key,
    ownerId,
    read(key, ownerId).filter((t) => t !== value),
  )
}
