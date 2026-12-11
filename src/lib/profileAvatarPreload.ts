export type ImageFetchPriority = 'high' | 'low' | 'auto'

const readyAvatars = new Set<string>()
const pendingAvatars = new Map<string, Promise<boolean>>()

export function isProfileAvatarReady(url: string | null | undefined): boolean {
  return Boolean(url && readyAvatars.has(url))
}

export function preloadProfileAvatar(
  url: string | null | undefined,
  fetchPriority: ImageFetchPriority = 'auto',
): Promise<boolean> {
  if (!url || typeof Image === 'undefined') return Promise.resolve(false)
  if (readyAvatars.has(url)) return Promise.resolve(true)

  const pending = pendingAvatars.get(url)
  if (pending) return pending

  const task = new Promise<boolean>((resolve) => {
    const image = new Image()
    let settled = false

    const finish = (loaded: boolean) => {
      if (settled) return
      settled = true
      image.onload = null
      image.onerror = null

      if (loaded) readyAvatars.add(url)
      else pendingAvatars.delete(url)

      resolve(loaded)
    }

    image.decoding = 'async'
    image.referrerPolicy = 'no-referrer'
    image.fetchPriority = fetchPriority
    image.onload = () => {
      if (typeof image.decode === 'function') {
        void image.decode().catch(() => undefined).finally(() => finish(true))
      } else {
        finish(true)
      }
    }
    image.onerror = () => finish(false)
    image.src = url

    if (image.complete && image.naturalWidth > 0) finish(true)
  })

  pendingAvatars.set(url, task)
  return task
}
