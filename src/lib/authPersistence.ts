const AUTH_PERSISTENCE_KEY = 'x-perience:auth-persistence'
const RECOVERY_DRAFT_KEY = 'x-perience:first-account-draft'

type AuthPersistenceMode = 'local' | 'session'

const SENSITIVE_CACHE_KEYS = new Set([
  'x-perience:auth-snapshot',
  'x-perience:accounts-session-cache',
  'x-perience:trades-session-cache',
  'x-perience:profile-cache',
  'x-perience:tradeprefs-cache',
  'x-perience.tickers',
  RECOVERY_DRAFT_KEY,
])

const SENSITIVE_CACHE_PREFIXES = [
  `${RECOVERY_DRAFT_KEY}:`,
  'x-perience.history.v2.',
  'x-perience.history.',
]

function localStore(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

function sessionStore(): Storage | null {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage
  } catch {
    return null
  }
}

function readMode(): AuthPersistenceMode | null {
  try {
    if (sessionStore()?.getItem(AUTH_PERSISTENCE_KEY) === 'session') return 'session'
  } catch {
    // Continue with persistent storage when tab storage is unavailable.
  }
  try {
    if (localStore()?.getItem(AUTH_PERSISTENCE_KEY) === 'local') return 'local'
  } catch {
    // The safe default below is session-only.
  }
  return null
}

function isSensitiveCacheKey(key: string): boolean {
  return SENSITIVE_CACHE_KEYS.has(key)
    || SENSITIVE_CACHE_PREFIXES.some((prefix) => key.startsWith(prefix))
}

function isRecoveryDraftKey(key: string): boolean {
  return key === RECOVERY_DRAFT_KEY || key.startsWith(`${RECOVERY_DRAFT_KEY}:`)
}

function keys(storage: Storage | null): string[] {
  if (!storage) return []
  try {
    return Array.from({ length: storage.length }, (_, index) => storage.key(index))
      .filter((key): key is string => Boolean(key))
  } catch {
    return []
  }
}

function migrateSensitiveCaches(destination: Storage | null, source: Storage | null): void {
  if (!source) return
  for (const key of keys(source)) {
    if (!isSensitiveCacheKey(key)) continue
    try {
      const value = source.getItem(key)
      if (value != null && destination) destination.setItem(key, value)
      source.removeItem(key)
    } catch {
      // Cached data is optional; the cloud remains authoritative.
    }
  }
}

export function authSessionIsPersistent(): boolean {
  return readMode() === 'local'
}

export function setAuthPersistence(persistent: boolean, authStorageKeys: readonly string[]): void {
  const local = localStore()
  const session = sessionStore()
  const source = persistent ? session : local
  const destination = persistent ? local : session

  const authValues = authStorageKeys.map((key) => {
    try {
      return [key, source?.getItem(key) ?? destination?.getItem(key) ?? null] as const
    } catch {
      return [key, null] as const
    }
  })

  try {
    if (persistent) {
      session?.removeItem(AUTH_PERSISTENCE_KEY)
      local?.setItem(AUTH_PERSISTENCE_KEY, 'local')
    } else {
      local?.removeItem(AUTH_PERSISTENCE_KEY)
      session?.setItem(AUTH_PERSISTENCE_KEY, 'session')
    }
  } catch {
    // The storage adapter still defaults to session-only when markers fail.
  }

  for (const [key, value] of authValues) {
    try {
      if (value != null) destination?.setItem(key, value)
      source?.removeItem(key)
    } catch {
      // Local storage may be unavailable.
    }
  }
  migrateSensitiveCaches(destination, source)
}

export function readSensitiveCache(key: string): string | null {
  try {
    return authSessionIsPersistent()
      ? localStore()?.getItem(key) ?? sessionStore()?.getItem(key) ?? null
      : sessionStore()?.getItem(key) ?? null
  } catch {
    return null
  }
}

export function writeSensitiveCache(key: string, value: string): void {
  const persistent = authSessionIsPersistent()
  try { sessionStore()?.setItem(key, value) } catch { /* cache is optional */ }
  try {
    if (persistent) localStore()?.setItem(key, value)
    else localStore()?.removeItem(key)
  } catch {
    // Cache is optional.
  }
}

export function removeSensitiveCache(key: string): void {
  try { localStore()?.removeItem(key) } catch { /* storage unavailable */ }
  try { sessionStore()?.removeItem(key) } catch { /* storage unavailable */ }
}

export function clearSensitiveCaches(options: { preserveRecoveryDrafts?: boolean } = {}): void {
  for (const storage of [localStore(), sessionStore()]) {
    for (const key of keys(storage)) {
      if (!isSensitiveCacheKey(key)) continue
      if (options.preserveRecoveryDrafts && isRecoveryDraftKey(key)) continue
      try { storage?.removeItem(key) } catch { /* storage unavailable */ }
    }
  }
}
