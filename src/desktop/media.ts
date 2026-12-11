import { assertJournalWritable } from '../lib/demoSession'
import { workspace } from './workspace'

const prefix = 'storage://card-images/'
const references = /(?:storage:\/\/card-images\/|https?:\/\/[^"'()\s<>]+\/storage\/v1\/object\/(?:public|sign|authenticated)\/card-images\/)[^"'()\s<>\\]+/gi

export type UploadedImage = { url: string; path: string }
export type ResolveStorageUrlsOptions = { signedUrlTtlSeconds?: number; cacheTtlMs?: number; forceRefresh?: boolean }

function pathOf(reference: string): string | null {
  const found = reference.match(references)?.[0]
  if (!found || found !== reference) return null
  const marker = found.toLowerCase().indexOf('card-images/') + 'card-images/'.length
  try { return decodeURIComponent(found.slice(marker).split(/[?#]/, 1)[0]) || null } catch { return null }
}

const canonical = (path: string) => `${prefix}${path.split('/').map(encodeURIComponent).join('/')}`
export const isCanonicalStorageReference = (value: string | null | undefined) => Boolean(value?.toLowerCase().startsWith(prefix))
export const isStorageReference = (value: string | null | undefined) => Boolean(value && pathOf(value))
export const storageImageIdentity = (value: string | null | undefined) => value && pathOf(value) ? canonical(pathOf(value)!) : value ?? ''

export function canonicalizeStorageUrls<T>(value: T): T {
  return mapReferences(value, canonical) as T
}

function mapReferences(value: unknown, resolve: (path: string) => string): unknown {
  if (typeof value === 'string') return value
    .replace(/(?:xperience:\/\/workspace)?\/local-media\?path=([^"'()\s<>\\&]+)/gi, (reference, encoded: string) => {
      try { return resolve(decodeURIComponent(encoded)) } catch { return reference }
    })
    .replace(references, reference => {
      const path = pathOf(reference)
      return path ? resolve(path) : reference
    })
  if (Array.isArray(value)) return value.map(item => mapReferences(item, resolve))
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, mapReferences(item, resolve)]))
  return value
}

const mediaUrl = (path: string) => `/local-media?path=${encodeURIComponent(path)}`
export async function resolveStorageUrls<T>(value: T, _options?: ResolveStorageUrlsOptions): Promise<T> {
  return mapReferences(value, mediaUrl) as T
}
export function cachedImageSource(reference: string): string {
  const path = pathOf(reference)
  return path ? mediaUrl(path) : reference
}
export async function resolveImageSource(reference: string) { return cachedImageSource(reference) }
export function imageUrlsIn(content: string | null | undefined) {
  return content ? canonicalizeStorageUrls(content).match(references) ?? [] : []
}

export async function uploadImage(file: File, _cardId?: string, options: { maxDim?: number } = {}): Promise<UploadedImage> {
  assertJournalWritable()
  if (!file.type.startsWith('image/') || file.size > 20 * 1024 * 1024) throw new Error('Invalid image')
  const bitmap = await createImageBitmap(file)
  try {
    if (bitmap.width * bitmap.height > 32_000_000) throw new Error('Image dimensions are too large')
    const maxDim = Math.max(64, Math.min(1600, options.maxDim ?? 1600))
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Could not prepare image')
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(
      value => value ? resolve(value) : reject(new Error('Could not encode image')), 'image/webp', 0.82,
    ))
    const path = `local/${crypto.randomUUID()}.webp`
    await workspace().saveMedia(path, blob.type, new Uint8Array(await blob.arrayBuffer()))
    return { url: canonical(path), path }
  } finally { bitmap.close() }
}

// Existing attachments may be referenced by several imported documents. Keep
// them in the backup until a reference-aware cleanup is available.
export async function deleteStored(_path: string) {}
export async function deleteCardImages(_content?: string | null, _cover?: string | null, _keep?: Set<string>) {}
