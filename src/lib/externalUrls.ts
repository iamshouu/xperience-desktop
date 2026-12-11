/** Strict URL normalization for user-authored rich-text links. */
export function safeRichTextUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  const hasControlCharacters = [...trimmed].some(character => {
    const code = character.charCodeAt(0)
    return code <= 31 || code === 127
  })
  if (!trimmed || trimmed.length > 2_048 || hasControlCharacters) return null
  try {
    const url = new URL(trimmed)
    if (url.protocol === 'http:' || url.protocol === 'https:') {
      if (!url.hostname || url.username || url.password) return null
      return url.href
    }
    if (url.protocol === 'mailto:') {
      if (!url.pathname.includes('@') || /%(?:0a|0d)/i.test(url.href)) return null
      return url.href
    }
    return null
  } catch {
    return null
  }
}

