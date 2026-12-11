import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  getCachedCollection,
  primeCachedDoc,
  removeCachedDoc,
  subscribeCollection,
} from "../desktop/documents"
import {
  computeBacktestTrade,
  deleteSet as deleteSetDoc,
  deleteBacktestTrade as deleteBacktestTradeDoc,
  patchSet,
  saveSet,
  saveBacktestTrade,
  updateBacktestTrade as updateBacktestTradeDoc,
  effectiveR,
  moneyFor,
  type BacktestSet,
  type BacktestTrade,
  type ComputedBacktestTrade,
} from '../lib/backtests'
import { DEMO_MODE, DEMO_BACKTEST_SETS, DEMO_BACKTEST_TRADES } from '../lib/demoData'
import { catchWrite } from '../lib/reportError'
import { useAuth } from './useAuth'
import { isReadonlyDemo } from '../lib/demoSession'

function sortSets(sets: BacktestSet[]): BacktestSet[] {
  return [...sets].sort((a, b) => (a.order - b.order) || (a.createdAt - b.createdAt))
}

export interface BacktestSetsApi {
  sets: BacktestSet[]
  loaded: boolean
  create: (set: BacktestSet) => Promise<void>
  update: (id: string, patch: Partial<BacktestSet>) => void
  remove: (id: string) => void
}

export function useBacktestSets(): BacktestSetsApi {
  const { user, loading: authLoading } = useAuth()
  const [sets, setSets] = useState<BacktestSet[]>(() => {
    const cached = getCachedCollection<BacktestSet>('backtestSets')
    return cached ? sortSets(cached) : []
  })
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    if (authLoading) return
    if (!user) {
      setSets(isReadonlyDemo() ? sortSets(getCachedCollection<BacktestSet>('backtestSets') ?? []) : DEMO_MODE ? sortSets(DEMO_BACKTEST_SETS) : [])
      setLoaded(true)
      return
    }
    return subscribeCollection<BacktestSet>(
      'backtestSets',
      (items) => {
        setLoaded(true)
        setSets(sortSets(items))
      },
      () => {
        setLoaded(true)
      },
    )
  }, [user, authLoading])

  const create = useCallback((set: BacktestSet) => {
    if (isReadonlyDemo()) return Promise.resolve()
    setSets((prev) => sortSets([...prev, set]))
    primeCachedDoc('backtestSets', set)
    return saveSet(set)
  }, [])

  const update = useCallback((id: string, patch: Partial<BacktestSet>) => {
    if (isReadonlyDemo()) return
    setSets((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)))
    const cached = getCachedCollection<BacktestSet>('backtestSets')?.find((s) => s.id === id)
    if (cached) primeCachedDoc('backtestSets', { ...cached, ...patch })
    patchSet(id, patch).catch(catchWrite('backtests.set.update'))
  }, [])

  const remove = useCallback((id: string) => {
    if (isReadonlyDemo()) return
    setSets((prev) => prev.filter((s) => s.id !== id))
    removeCachedDoc('backtestSets', id)
    deleteSetDoc(id).catch(catchWrite('backtests.set.delete'))
  }, [])

  return { sets, loaded, create, update, remove }
}

export interface BacktestTradesQuery {
  trades: ComputedBacktestTrade[]
  loading: boolean
  add: (trade: BacktestTrade) => void
  update: (id: string, patch: Partial<BacktestTrade>) => void
  remove: (id: string) => void
}

export function useBacktestTrades(setId?: string): BacktestTradesQuery {
  const { user, loading: authLoading } = useAuth()
  const [all, setAll] = useState<ComputedBacktestTrade[]>(() => {
    const cached = getCachedCollection<BacktestTrade>('backtestTrades')
    return cached ? cached.map(computeBacktestTrade) : []
  })
  const [loaded, setLoaded] = useState(
    () => getCachedCollection('backtestTrades') != null,
  )

  useEffect(() => {
    if (authLoading) return
    if (!user) {
      setAll(isReadonlyDemo() ? (getCachedCollection<BacktestTrade>('backtestTrades') ?? []).map(computeBacktestTrade) : DEMO_MODE ? DEMO_BACKTEST_TRADES.map(computeBacktestTrade) : [])
      setLoaded(true)
      return
    }
    return subscribeCollection<BacktestTrade>(
      'backtestTrades',
      (items) => {
        setAll(items.map(computeBacktestTrade))
        setLoaded(true)
      },
      () => setLoaded(true),
    )
  }, [user, authLoading])

  const add = useCallback((trade: BacktestTrade) => {
    if (isReadonlyDemo()) return
    setAll((prev) => [...prev, computeBacktestTrade(trade)])
    saveBacktestTrade(trade).catch(catchWrite('backtests.trade.add'))
  }, [])

  const update = useCallback((id: string, patch: Partial<BacktestTrade>) => {
    if (isReadonlyDemo()) return
    setAll((prev) =>
      prev.map((t) => (t.id === id ? computeBacktestTrade({ ...t, ...patch }) : t)),
    )
    updateBacktestTradeDoc(id, patch).catch(catchWrite('backtests.trade.update'))
  }, [])

  const remove = useCallback((id: string) => {
    if (isReadonlyDemo()) return
    setAll((prev) => prev.filter((t) => t.id !== id))
    deleteBacktestTradeDoc(id).catch(catchWrite('backtests.trade.delete'))
  }, [])

  const trades = useMemo(
    () => (setId ? all.filter((t) => t.setId === setId) : all),
    [all, setId],
  )

  return { trades, loading: authLoading || !loaded, add, update, remove }
}


export interface ModeStats {
  sum: number
  expectancy: number
  avgWin: number
  avgLoss: number
  profitFactor: number
  equityPath: number[]
  maxDD: number
  maxDDPct: number
  best: number
  worst: number
}

export interface RBucket {
  label: string
  count: number
  tone: 'up' | 'down' | 'flat'
}

export interface BacktestStats {
  hasTrades: boolean
  count: number
  wins: number
  losses: number
  bes: number
  winRate: number
  streak: number
  bestStreak: number
  rBuckets: RBucket[]
  r: ModeStats
  money: ModeStats
}

function summarize(values: number[], capitalBase?: number): ModeStats {
  const count = values.length
  const sum = values.reduce((a, b) => a + b, 0)
  const winVals = values.filter((v) => v > 0)
  const lossVals = values.filter((v) => v < 0)
  const grossWin = winVals.reduce((a, b) => a + b, 0)
  const grossLoss = Math.abs(lossVals.reduce((a, b) => a + b, 0))
  const equityPath = [0]
  let running = 0
  let peak = 0
  let maxDD = 0
  for (const v of values) {
    running += v
    equityPath.push(running)
    if (running > peak) peak = running
    const dd = peak - running
    if (dd > maxDD) maxDD = dd
  }
  return {
    sum,
    expectancy: count > 0 ? sum / count : 0,
    avgWin: winVals.length > 0 ? grossWin / winVals.length : 0,
    avgLoss: lossVals.length > 0 ? -grossLoss / lossVals.length : 0,
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? Infinity : 0,
    equityPath,
    maxDD,
    maxDDPct: capitalBase && capitalBase > 0 ? (maxDD / capitalBase) * 100 : 0,
    best: count > 0 ? Math.max(...values) : 0,
    worst: count > 0 ? Math.min(...values) : 0,
  }
}

function bucketOf(r: number): number {
  if (r <= -2) return 0
  if (r <= -1) return 1
  if (r < 0) return 2
  if (r === 0) return 3
  if (r <= 1) return 4
  if (r <= 2) return 5
  if (r <= 3) return 6
  return 7
}

const BUCKET_DEFS: { label: string; tone: 'up' | 'down' | 'flat' }[] = [
  { label: '≤−2R', tone: 'down' },
  { label: '−2…−1R', tone: 'down' },
  { label: '−1…0R', tone: 'down' },
  { label: 'BE', tone: 'flat' },
  { label: '0…1R', tone: 'up' },
  { label: '1…2R', tone: 'up' },
  { label: '2…3R', tone: 'up' },
  { label: '>3R', tone: 'up' },
]

export function useBacktestStats(
  trades: ComputedBacktestTrade[],
  capital: number,
  defaultRiskPct = 0,
): BacktestStats {
  return useMemo(() => {
    const closed = [...trades]
      .filter((t) => t.status === 'closed')
      .sort((a, b) => a.createdAt - b.createdAt)

    const wins = closed.filter((t) => t.effectiveResult === 'win').length
    const losses = closed.filter((t) => t.effectiveResult === 'lose').length
    const bes = closed.filter((t) => t.effectiveResult === 'be').length
    const decided = wins + losses

    let streak = 0
    for (let i = closed.length - 1; i >= 0; i--) {
      if (closed[i].effectiveResult === 'lose') break
      streak++
    }
    let bestStreak = 0
    let curr = 0
    for (const t of closed) {
      if (t.effectiveResult === 'lose') curr = 0
      else { curr++; if (curr > bestStreak) bestStreak = curr }
    }

    const counts = Array(BUCKET_DEFS.length).fill(0)
    for (const t of closed) counts[bucketOf(effectiveR(t))]++
    const rBuckets: RBucket[] = BUCKET_DEFS.map((d, i) => ({ ...d, count: counts[i] }))

    return {
      hasTrades: closed.length > 0,
      count: closed.length,
      wins,
      losses,
      bes,
      winRate: decided > 0 ? (wins / decided) * 100 : 0,
      streak,
      bestStreak,
      rBuckets,
      r: summarize(closed.map((t) => effectiveR(t))),
      money: summarize(closed.map((t) => moneyFor(t, capital, defaultRiskPct)), capital),
    }
  }, [trades, capital, defaultRiskPct])
}
