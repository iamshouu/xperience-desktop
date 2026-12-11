import { CRYPTO_TICKERS } from './cryptoTickers'
import { readSensitiveCache, writeSensitiveCache } from './authPersistence'

const KEY = 'x-perience.tickers'

const CORE_DEFAULTS = [
  'EUR/USD', 'GBP/USD', 'USD/CAD', 'AUD/USD',
  'GER40', 'NAS100', 'SPX500',
  'XAU/USD', 'XAG/USD',
] as const

const DEFAULTS: readonly string[] = [...CORE_DEFAULTS, ...CRYPTO_TICKERS]
const BUILT_IN = new Set(DEFAULTS)

function readUserTickers(): string[] {
  try {
    const raw = readSensitiveCache(KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((t): t is string => typeof t === 'string') : []
  } catch {
    return []
  }
}

function writeUserTickers(list: string[]) {
  writeSensitiveCache(KEY, JSON.stringify(list))
}

export function getTickers(): string[] {
  const user = readUserTickers()
  const merged: string[] = [...DEFAULTS]
  for (const t of user) {
    if (!BUILT_IN.has(t) && !merged.includes(t)) merged.push(t)
  }
  return merged
}

export function rememberTicker(raw: string) {
  const sym = raw.trim().toUpperCase()
  if (!sym) return
  if (BUILT_IN.has(sym)) return
  const list = readUserTickers()
  const filtered = list.filter((t) => t !== sym)
  writeUserTickers([sym, ...filtered])
}

export function isBuiltInTicker(sym: string) {
  return BUILT_IN.has(sym)
}

export function forgetTicker(sym: string) {
  if (BUILT_IN.has(sym)) return
  const list = readUserTickers().filter((t) => t !== sym)
  writeUserTickers(list)
}
