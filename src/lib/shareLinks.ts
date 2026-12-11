export type ShareLanguage = 'en' | 'ru' | 'uk'
export type ShareKind = 'plan' | 'profile' | 'invite'

export const SHARE_VERSION = 'cosmic-20261007'
export const SHARE_IMAGE_PATH = `/share/xperience-${SHARE_VERSION}.png`
export const SHARE_KINDS: ShareKind[] = ['plan', 'profile', 'invite']
export const SHARE_LANGUAGES: ShareLanguage[] = ['en', 'ru', 'uk']

export function shareEntryPath(kind: ShareKind, lang: ShareLanguage): string {
  return `/share/${lang}/${kind}/`
}

/** A real static HTML entry lets crawlers read metadata without running React. */
export function publicShareUrl(kind: ShareKind, id: string, lang: ShareLanguage = 'en', origin?: string): string {
  const query = new URLSearchParams({ id, v: SHARE_VERSION })
  const path = `${shareEntryPath(kind, lang)}?${query}`
  // This module is also imported by the Node-side SEO build (without DOM types).
  const browserWindow = (globalThis as { window?: { location: { origin: string } } }).window
  const base = origin ?? browserWindow?.location.origin
  return base ? new URL(path, base).toString() : path
}

/** Only same-origin, known public destinations; never accept a redirect URL. */
export function resolveShareTarget(pathname: string, search: string): string | null {
  const match = pathname.match(/^\/share\/(en|ru|uk)\/(plan|profile|invite)\/?$/)
  if (!match) return null
  const query = new URLSearchParams(search)
  const id = query.get('id') ?? ''
  const kind = match[2] as ShareKind
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
  if (!(kind === 'invite' ? /^[a-f0-9]{16}$/i : uuid).test(id)) return null
  const route = { plan: 'plan', profile: 'trader', invite: 'r' }[kind]
  const ref = query.get('ref')
  const suffix = kind === 'profile' && ref && /^[a-f0-9]{16}$/i.test(ref)
    ? `?ref=${encodeURIComponent(ref)}` : ''
  return `/${route}/${encodeURIComponent(id)}${suffix}`
}
