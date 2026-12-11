import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { subscribeCollection } from "../desktop/documents"
import {
  applyAccountOverlay,
  reconcileAddedAccounts,
  subscribeAccountOverlay,
  type Account,
} from '../lib/accounts'
import { DEMO_ACCOUNTS, DEMO_MODE } from '../lib/demoData'
import { readSensitiveCache, removeSensitiveCache, writeSensitiveCache } from '../lib/authPersistence'
import { useAuth } from './useAuth'
import { getDemoCollection, isReadonlyDemo } from '../lib/demoSession'

const CACHE_KEY = 'x-perience:accounts-session-cache'
const ANONYMOUS_KEY = '__anonymous__'
const DEMO_KEY = '__demo__'

function parseCache(raw: string | null, uid: string): Account[] | null {
  if (!raw) return null
  try {
    const cached = JSON.parse(raw) as { uid?: string; accounts?: Account[] }
    return cached.uid === uid && Array.isArray(cached.accounts) ? cached.accounts : null
  } catch {
    return null
  }
}

function readPersistentCache(uid: string): Account[] | null {
  return parseCache(readSensitiveCache(CACHE_KEY), uid)
}

function writePersistentCache(uid: string, accounts: Account[]): void {
  const payload = JSON.stringify({ uid, accounts })
  writeSensitiveCache(CACHE_KEY, payload)
}

function clearPersistentCache(): void {
  removeSensitiveCache(CACHE_KEY)
}

export interface AccountsQuery {
  accounts: Account[]
  loading: boolean
  remoteResolved: boolean
  error: Error | null
  retry: () => void
}

const AccountsContext = createContext<AccountsQuery | null>(null)

function useAccountsQuerySource(): AccountsQuery {
  const { user, loading: authLoading } = useAuth()
  const readonly = isReadonlyDemo()
  const queryKey = readonly || DEMO_MODE && !user ? DEMO_KEY : user?.uid ?? ANONYMOUS_KEY
  const cachedAtRender = readonly ? getDemoCollection<Account>('accounts') : user
    ? readPersistentCache(user.uid)
    : DEMO_MODE && !authLoading
      ? DEMO_ACCOUNTS
      : null
  const [base, setBase] = useState<Account[]>(() => cachedAtRender ?? [])
  const [readyFor, setReadyFor] = useState<string | null>(() => (
    cachedAtRender != null ? queryKey : !authLoading && !user ? queryKey : null
  ))
  const [remoteResolvedFor, setRemoteResolvedFor] = useState<string | null>(() => (
    !authLoading && (!user || DEMO_MODE) ? queryKey : null
  ))
  const [failure, setFailure] = useState<{ key: string; error: Error } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [, setTick] = useState(0)

  const retry = useCallback(() => setAttempt((value) => value + 1), [])

  useEffect(() => {
    if (authLoading) return

    if (readonly) {
      setBase(getDemoCollection<Account>('accounts'))
      setReadyFor(DEMO_KEY)
      setRemoteResolvedFor(DEMO_KEY)
      setFailure(null)
      return
    }

    if (DEMO_MODE && !user) {
      setBase(DEMO_ACCOUNTS)
      setReadyFor(DEMO_KEY)
      setRemoteResolvedFor(DEMO_KEY)
      setFailure(null)
      return
    }

    if (!user) {
      clearPersistentCache()
      setBase([])
      setReadyFor(ANONYMOUS_KEY)
      setRemoteResolvedFor(ANONYMOUS_KEY)
      setFailure(null)
      return
    }

    setRemoteResolvedFor(null)
    setFailure(null)

    const cached = readPersistentCache(user.uid)
    if (cached != null) {
      setBase(cached)
      setReadyFor(user.uid)
    } else {
      setBase([])
      setReadyFor(null)
    }

    return subscribeCollection<Account>(
      'accounts',
      (items, meta) => {
        if (meta.source === 'remote') reconcileAddedAccounts(items, user.uid)
        setBase(items)
        writePersistentCache(user.uid, items)
        setReadyFor(user.uid)
        if (meta.source === 'remote') {
          setRemoteResolvedFor(user.uid)
          setFailure(null)
        }
      },
      (error) => {
        console.error('[accounts.subscribe] failed:', error)
        setReadyFor(user.uid)
        setRemoteResolvedFor(user.uid)
        setFailure({ key: user.uid, error })
      },
    )
  }, [user, authLoading, attempt, readonly])

  useEffect(() => subscribeAccountOverlay(() => setTick((tick) => tick + 1)), [])

  const currentBase = readyFor === queryKey ? base : []
  return {
    accounts: readonly ? currentBase : applyAccountOverlay(currentBase),
    loading: authLoading || readyFor !== queryKey,
    remoteResolved: remoteResolvedFor === queryKey,
    error: failure?.key === queryKey ? failure.error : null,
    retry,
  }
}

export function AccountsProvider({ children }: { children: ReactNode }) {
  const query = useAccountsQuerySource()
  return createElement(AccountsContext.Provider, { value: query }, children)
}

export function useAccountsQuery(): AccountsQuery {
  const query = useContext(AccountsContext)
  if (!query) {
    throw new Error('useAccountsQuery must be used within AccountsProvider')
  }
  return query
}

export function useAccounts(): Account[] {
  return useAccountsQuery().accounts
}
