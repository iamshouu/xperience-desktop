import { assertJournalWritable } from '../lib/demoSession'
import { workspace } from './workspace'
import { canonicalizeStorageUrls } from './media'

type Row = { id: string } & Record<string, unknown>
const cache = new Map<string, Row[]>()
const listeners = new Map<string, Set<() => Promise<void>>>()

export async function refreshCollections(): Promise<void> {
  cache.clear()
  await Promise.all([...listeners.values()].flatMap(group => [...group].map(listener => listener())))
}

async function refresh(name: string) {
  cache.delete(name)
  await Promise.all([...listeners.get(name) ?? []].map(listener => listener()))
}

export function getCachedCollection<T>(name: string): Array<T & { id: string }> | undefined {
  return cache.get(name) as Array<T & { id: string }> | undefined
}

export function primeCachedDoc<T>(name: string, item: T & { id: string }) {
  const items = cache.get(name)
  if (items) cache.set(name, [...items.filter(row => row.id !== item.id), item as Row])
}

export function removeCachedDoc(name: string, id: string) {
  const items = cache.get(name)
  if (items) cache.set(name, items.filter(row => row.id !== id))
}

export function subscribeCollection<T>(name: string, callback: (rows: Array<T & { id: string }>, meta: { source: 'cache' | 'remote' }) => void, onError?: (error: Error) => void, _options?: { resolveImages?: boolean }) {
  let generation = 0
  let active = true
  const read = async () => {
    const request = ++generation
    try {
      const rows = await workspace().list(name)
      if (!active || generation !== request) return
      cache.set(name, rows)
      callback(rows as Array<T & { id: string }>, { source: 'remote' })
    } catch (error) {
      if (active && generation === request) onError?.(error instanceof Error ? error : new Error(String(error)))
    }
  }
  const cached = getCachedCollection<T>(name)
  if (cached) callback(cached, { source: 'cache' })
  const group = listeners.get(name) ?? new Set()
  group.add(read)
  listeners.set(name, group)
  void read()
  return () => {
    active = false
    group.delete(read)
    if (!group.size) listeners.delete(name)
  }
}

export function subscribeDoc<T>(name: string, id: string, callback: (value: (T & { id: string }) | null) => void, onError?: (error: Error) => void) {
  return subscribeCollection<T>(name, rows => callback(rows.find(row => row.id === id) ?? null), onError)
}

export async function upsertDoc<T extends object>(name: string, id: string, patch: T) {
  assertJournalWritable()
  await workspace().upsert(name, id, canonicalizeStorageUrls(patch))
  await refresh(name)
}

export async function removeDoc(name: string, id: string) {
  assertJournalWritable()
  await workspace().remove(name, id)
  await refresh(name)
}

export async function removeDocsWhere(name: string, field: string, value: string) {
  assertJournalWritable()
  await workspace().removeWhere(name, field, value)
  await refresh(name)
}

export async function clearCollection(name: string) {
  assertJournalWritable()
  await workspace().clear(name)
  await refresh(name)
}

export async function clearAllUserDocs() {
  assertJournalWritable()
  await workspace().clearAll()
  await refreshCollections()
}
