const EVENT = 'x-perience:active-account-change'
import { isReadonlyDemo } from './demoSession'
let demoAccount: string | null = 'demo-main'
const STORAGE_KEY = 'x-perience:active-account'

export function getActiveAccount(): string | null {
  if (isReadonlyDemo()) return demoAccount
  if (typeof localStorage !== 'undefined') {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) return raw
  }
  return null
}

export function setActiveAccount(id: string | null) {
  if (isReadonlyDemo()) {
    demoAccount = id
    window.dispatchEvent(new CustomEvent(EVENT))
    return
  }
  if (typeof localStorage !== 'undefined') {
    try {
      if (id) localStorage.setItem(STORAGE_KEY, id)
      else localStorage.removeItem(STORAGE_KEY)
    } catch {
      // storage unavailable (private mode / quota) — non-critical
    }
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(EVENT))
}

export function onActiveAccountChange(handler: () => void) {
  window.addEventListener(EVENT, handler)
  return () => window.removeEventListener(EVENT, handler)
}
