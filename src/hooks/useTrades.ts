import { useEffect, useMemo, useState } from 'react'
import { getCachedCollection, subscribeCollection } from "../desktop/documents"
import {
  applyTradeOverlay,
  computeTrade,
  reconcileOverlay,
  subscribeTradeOverlay,
  type ComputedTrade,
  type Trade,
} from '../lib/trades'
import { DEMO_MODE, DEMO_TRADES } from '../lib/demoData'
import { readSensitiveCache, removeSensitiveCache, writeSensitiveCache } from '../lib/authPersistence'
import { useAuth } from './useAuth'
import { getDemoCollection, isReadonlyDemo } from '../lib/demoSession'

const CACHE_KEY = 'x-perience:trades-session-cache'
const ANONYMOUS_KEY = '__anonymous__'
const DEMO_KEY = '__demo__'

export interface TradesQuery {
  trades: ComputedTrade[]
  loading: boolean
  error: boolean
}

function parseCache(raw: string | null, uid: string): Trade[] | null {
  if (!raw) return null
  try {
    const cached = JSON.parse(raw) as { uid?: string; trades?: Trade[] }
    return cached.uid === uid && Array.isArray(cached.trades) ? cached.trades : null
  } catch {
    return null
  }
}

function readPersistentCache(uid: string): Trade[] | null {
  return parseCache(readSensitiveCache(CACHE_KEY), uid)
}

function writePersistentCache(uid: string, trades: Trade[]): void {
  const payload = JSON.stringify({ uid, trades })
  writeSensitiveCache(CACHE_KEY, payload)
}

function clearPersistentCache(): void {
  removeSensitiveCache(CACHE_KEY)
}

export function useTradesQuery(): TradesQuery {
  const { user, loading: authLoading } = useAuth()
  const readonly = isReadonlyDemo()
  const queryKey = readonly || DEMO_MODE && !user ? DEMO_KEY : user?.uid ?? ANONYMOUS_KEY
  const cachedAtRender = readonly ? getDemoCollection<Trade>('trades') : user
    ? getCachedCollection<Trade>('trades') ?? readPersistentCache(user.uid)
    : DEMO_MODE && !authLoading
      ? DEMO_TRADES
      : null
  const [base, setBase] = useState<Trade[]>(() => cachedAtRender ?? [])
  const [readyFor, setReadyFor] = useState<string | null>(() => (
    cachedAtRender != null ? queryKey : !authLoading && !user ? queryKey : null
  ))
  const [error, setError] = useState(false)
  const [overlayTick, setOverlayTick] = useState(0)

  useEffect(() => subscribeTradeOverlay(() => setOverlayTick((tick) => tick + 1)), [])

  useEffect(() => {
    if (authLoading) return

    if (readonly) {
      setBase(getDemoCollection<Trade>('trades'))
      setReadyFor(DEMO_KEY)
      return
    }

    setError(false)
    if (DEMO_MODE && !user) {
      setBase(DEMO_TRADES)
      setReadyFor(DEMO_KEY)
      return
    }

    if (!user) {
      clearPersistentCache()
      setBase([])
      setReadyFor(ANONYMOUS_KEY)
      return
    }

    const cached = getCachedCollection<Trade>('trades') ?? readPersistentCache(user.uid)
    if (cached != null) {
      setBase(cached)
      setReadyFor(user.uid)
    } else {
      setBase([])
      setReadyFor(null)
    }

    return subscribeCollection<Trade>(
      'trades',
      (items) => {
        reconcileOverlay(items)
        setBase(items)
        writePersistentCache(user.uid, items)
        setReadyFor(user.uid)
        setError(false)
      },
      () => {
        setError(true)
        setReadyFor(user.uid)
      },
    )
  }, [user, authLoading, readonly])

  const trades = useMemo(
    () => (readonly ? base : applyTradeOverlay(base)).map(computeTrade),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [base, overlayTick, readonly],
  )

  return {
    trades,
    loading: authLoading || readyFor !== queryKey,
    error,
  }
}

export function useTrades(): ComputedTrade[] {
  return useTradesQuery().trades
}
