const EVENT = 'x-perience:theme-change'
const STORAGE_KEY = 'x-perience:theme'

export type Theme = 'light' | 'dark'

export const DEFAULT_THEME: Theme = 'light'


export function getTheme(): Theme {
  if (typeof localStorage !== 'undefined') {
    try {
      const stored = localStorage.getItem(STORAGE_KEY)
      if (stored === 'light' || stored === 'dark') return stored
    } catch { /* An unavailable preference store must not block startup. */ }
  }
  return DEFAULT_THEME
}

function applyTheme(theme: Theme) {
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', theme)
  }
}

export function setTheme(theme: Theme) {
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY, theme)
    } catch {
      // storage unavailable (private mode / quota) — non-critical
    }
  }
  applyTheme(theme)
  window.dispatchEvent(new CustomEvent(EVENT))
}

export function onThemeChange(handler: () => void) {
  window.addEventListener(EVENT, handler)
  return () => window.removeEventListener(EVENT, handler)
}

if (typeof document !== 'undefined') {
  const pathname = typeof window !== 'undefined' ? window.location.pathname : ''
  const isApp = pathname.startsWith('/app')
  applyTheme(isApp ? getTheme() : 'dark')
}

// Called only after a successful new signup, never for ordinary sign-in.
const initializedAccounts = new Set<string>()
export function initializeNewAccountTheme(userId: string): void {
  if (!userId || initializedAccounts.has(userId)) return
  const key = 'x-perience:initial-theme:' + userId
  try {
    if (localStorage.getItem(key) === '1') { initializedAccounts.add(userId); return }
    localStorage.setItem(key, '1')
  } catch { /* Memory still protects repeated auth events in this tab. */ }
  initializedAccounts.add(userId)
  setTheme('light')
}
