import { useEffect, useMemo, useState } from 'react'
import { useTrades } from './useTrades'
import { useAccounts } from './useAccounts'
import { useActiveAccount } from './useActiveAccount'
import { isAccountOpenForTrading } from '../lib/accounts'
import { realizedR, realizedPnl } from '../lib/trades'
import type { ComputedTrade, TradeSession } from '../lib/trades'

function localDateKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function pnlFor(t: ComputedTrade, capital: number): number | null {
  return realizedPnl(t, capital)
}

export interface SetupStat {
  setup: string
  count: number
  wins: number
  losses: number
  winRate: number
  avgR: number
}

export interface PairStat {
  name: string
  count: number
  pnl: number
}

export interface TradeHighlight {
  id: string
  symbol: string
  r: number
  pnl: number
}

export interface SessionStat {
  id: TradeSession
  count: number
  wins: number
  losses: number
  breakevens: number
  winRate: number
  sumR: number
  grossWinR: number
  grossLossR: number
  pnl: number
}

export interface DateRange {
  from: string
  to: string
}

export interface DashboardData {
  hasTrades: boolean
  closedTrades: ComputedTrade[]
  today: {
    dateKey: string
    r: number
    pnl: number
    trades: number
    wins: number
    losses: number
    breakevens: number
    winRate: number
    riskUsed: number
    openCount: number
    openSymbols: string[]
    best: TradeHighlight | null
    worst: TradeHighlight | null
    equityPath: number[]
    streak: number
  }
  metrics: {
    avgSize: number | null
    avgRisk: number | null
    maxDD: number
    streak: number
    bestStreak: number
  }
  accuracy: {
    value: number
    winPct: number
    bePct: number
    losePct: number
    wins: number
    breakevens: number
    losses: number
  }
  setups: SetupStat[]
  pairs: PairStat[]
  sessions: Record<TradeSession, SessionStat>
  sessionTotal: number
}

export function useDashboardData(
  profileCapital: number,
  range: DateRange | null = null,
): DashboardData {
  const trades = useTrades()
  const accounts = useAccounts()
  const [activeId] = useActiveAccount()

  const [minuteTick, setMinuteTick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setMinuteTick((v) => v + 1), 60_000)
    return () => clearInterval(id)
  }, [])

  const rangeKey = range ? `${range.from}_${range.to}` : 'all'

  return useMemo<DashboardData>(() => {
    const accountCap = new Map(accounts.map((a) => [a.id, a.capital]))
    const capFor = (t: ComputedTrade): number =>
      (t.accountId ? accountCap.get(t.accountId) : null) ?? profileCapital

    const activeAccount = activeId ? accounts.find((account) => account.id === activeId) : null
    const scoped = activeAccount && isAccountOpenForTrading(activeAccount)
      ? trades.filter((t) => t.accountId === activeAccount.id)
      : trades

    const todayKey = localDateKey(new Date())
    const inRange = range
      ? (t: ComputedTrade) => t.date >= range.from && t.date <= range.to
      : (_t: ComputedTrade) => true
    const rangedTrades = scoped.filter(inRange)
    const closedTrades = rangedTrades.filter((t) => t.status === 'closed')
    const openTrades = rangedTrades.filter((t) => t.status === 'open')

    const todayAll = scoped.filter((t) => t.date === todayKey)
    const todayClosed = todayAll.filter((t) => t.status === 'closed')
    const todayR = todayClosed.reduce((s, t) => s + realizedR(t), 0)
    const todayPnl = todayClosed.reduce((s, t) => s + (pnlFor(t, capFor(t)) ?? 0), 0)
    const todayWins = todayClosed.filter((t) => t.effectiveResult === 'win').length
    const todayLosses = todayClosed.filter((t) => t.effectiveResult === 'lose').length
    const todayBreakevens = todayClosed.filter((t) => t.effectiveResult === 'be').length
    const todayWinRate =
      todayWins + todayLosses > 0
        ? (todayWins / (todayWins + todayLosses)) * 100
        : 0
    const todayRiskUsed = todayAll.reduce((s, t) => s + (t.riskPct ?? 0), 0)
    const todayOpen = openTrades.filter((t) => t.date === todayKey)
    const todayOpenSymbols: string[] = []
    for (const t of todayOpen) {
      if (t.symbol && !todayOpenSymbols.includes(t.symbol)) {
        todayOpenSymbols.push(t.symbol)
      }
    }

    const todayHighlights: TradeHighlight[] = todayClosed.map((t) => ({
      id: t.id,
      symbol: t.symbol,
      r: realizedR(t),
      pnl: pnlFor(t, capFor(t)) ?? 0,
    }))
    const sortedByR = [...todayHighlights].sort((a, b) => {
      if (b.r !== a.r) return b.r - a.r
      return b.pnl - a.pnl
    })
    const bestToday: TradeHighlight | null = sortedByR[0] ?? null
    const worstCandidate = sortedByR[sortedByR.length - 1]
    const worstToday: TradeHighlight | null =
      sortedByR.length > 1 && worstCandidate && worstCandidate.r < 0
        ? worstCandidate
        : null

    const todayEquityPath: number[] = [0]
    const todayChrono = [...todayClosed].sort((a, b) => a.createdAt - b.createdAt)
    let runningToday = 0
    for (const tr of todayChrono) {
      runningToday += pnlFor(tr, capFor(tr)) ?? 0
      todayEquityPath.push(runningToday)
    }

    let todayStreak = 0
    for (let i = todayChrono.length - 1; i >= 0; i--) {
      if (todayChrono[i].effectiveResult === 'lose') break
      todayStreak++
    }

    const sizes = scoped.filter((t) => t.size != null).map((t) => t.size!)
    const avgSize = sizes.length
      ? sizes.reduce((a, b) => a + b, 0) / sizes.length
      : null
    const risks = scoped.filter((t) => t.riskPct != null).map((t) => t.riskPct!)
    const avgRisk = risks.length
      ? risks.reduce((a, b) => a + b, 0) / risks.length
      : null

    const chronoClosed = [...closedTrades].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
    )
    let running = 0
    let peak = 0
    let maxDDAbs = 0
    for (const t of chronoClosed) {
      running += pnlFor(t, capFor(t)) ?? 0
      if (running > peak) peak = running
      const dd = peak - running
      if (dd > maxDDAbs) maxDDAbs = dd
    }
    const baseForDd = profileCapital + peak || profileCapital
    const maxDD = baseForDd > 0 ? (maxDDAbs / baseForDd) * 100 : 0

    // Streaks run in trade-DATE order (chronoClosed), not insertion order, so
    // logging history out of order doesn't scramble the current/best streak.
    let streak = 0
    for (let i = chronoClosed.length - 1; i >= 0; i--) {
      if (chronoClosed[i].effectiveResult === 'lose') break
      streak++
    }
    let bestStreak = 0
    let curr = 0
    for (const t of chronoClosed) {
      if (t.effectiveResult === 'lose') {
        curr = 0
      } else {
        curr++
        if (curr > bestStreak) bestStreak = curr
      }
    }

    const wins = closedTrades.filter((t) => t.effectiveResult === 'win').length
    const losses = closedTrades.filter((t) => t.effectiveResult === 'lose').length
    const breakevens = closedTrades.filter((t) => t.effectiveResult === 'be').length
    const totalEffective = wins + losses + breakevens
    const winPct = totalEffective > 0 ? (wins / totalEffective) * 100 : 0
    const bePct = totalEffective > 0 ? (breakevens / totalEffective) * 100 : 0
    const losePct = totalEffective > 0 ? (losses / totalEffective) * 100 : 0

    const setupMap = new Map<string, {
      count: number
      wins: number
      losses: number
      rrSum: number
      rrCount: number
    }>()
    for (const t of closedTrades) {
      const key = t.setup?.trim()
      if (!key) continue
      let s = setupMap.get(key)
      if (!s) {
        s = { count: 0, wins: 0, losses: 0, rrSum: 0, rrCount: 0 }
        setupMap.set(key, s)
      }
      s.count++
      if (t.effectiveResult === 'win') s.wins++
      if (t.effectiveResult === 'lose') s.losses++
      if (t.rr != null) {
        s.rrSum += Math.abs(t.rr)
        s.rrCount++
      }
    }
    const setups: SetupStat[] = [...setupMap.entries()]
      .map(([setup, s]) => {
        const decided = s.wins + s.losses
        return {
          setup,
          count: s.count,
          wins: s.wins,
          losses: s.losses,
          winRate: decided > 0 ? (s.wins / decided) * 100 : 0,
          avgR: s.rrCount > 0 ? s.rrSum / s.rrCount : 0,
        }
      })
      .sort((a, b) => b.count - a.count)

    const pairMap = new Map<string, { count: number; pnl: number }>()
    for (const t of closedTrades) {
      let p = pairMap.get(t.symbol)
      if (!p) {
        p = { count: 0, pnl: 0 }
        pairMap.set(t.symbol, p)
      }
      p.count++
      p.pnl += pnlFor(t, capFor(t)) ?? 0
    }
    const pairs: PairStat[] = [...pairMap.entries()]
      .map(([name, p]) => ({ name, count: p.count, pnl: p.pnl }))
      .sort((a, b) => b.count - a.count)

    const SESSION_IDS: TradeSession[] = ['asia', 'frankfurt', 'london', 'ny', 'off']
    const sessions = SESSION_IDS.reduce((acc, id) => {
      acc[id] = {
        id,
        count: 0,
        wins: 0,
        losses: 0,
        breakevens: 0,
        winRate: 0,
        sumR: 0,
        grossWinR: 0,
        grossLossR: 0,
        pnl: 0,
      }
      return acc
    }, {} as Record<TradeSession, SessionStat>)

    for (const t of closedTrades) {
      const id: TradeSession = (t.session ?? 'off')
      const s = sessions[id]
      if (!s) continue
      s.count++
      if (t.effectiveResult === 'win') s.wins++
      else if (t.effectiveResult === 'lose') s.losses++
      else if (t.effectiveResult === 'be') s.breakevens++
      const tradeR = realizedR(t)
      s.sumR += tradeR
      if (tradeR > 0) s.grossWinR += tradeR
      if (tradeR < 0) s.grossLossR += Math.abs(tradeR)
      s.pnl += pnlFor(t, capFor(t)) ?? 0
    }
    for (const id of SESSION_IDS) {
      const s = sessions[id]
      const decided = s.wins + s.losses
      s.winRate = decided > 0 ? (s.wins / decided) * 100 : 0
    }
    const sessionTotal = SESSION_IDS.reduce((sum, id) => sum + sessions[id].count, 0)

    return {
      hasTrades: scoped.length > 0,
      closedTrades: [...closedTrades].sort((a, b) => a.createdAt - b.createdAt),
      today: {
        dateKey: todayKey,
        r: todayR,
        pnl: todayPnl,
        trades: todayClosed.length,
        wins: todayWins,
        losses: todayLosses,
        breakevens: todayBreakevens,
        winRate: todayWinRate,
        riskUsed: todayRiskUsed,
        openCount: todayOpen.length,
        openSymbols: todayOpenSymbols,
        best: bestToday,
        worst: worstToday,
        equityPath: todayEquityPath,
        streak: todayStreak,
      },
      metrics: {
        avgSize,
        avgRisk,
        maxDD,
        streak,
        bestStreak,
      },
      accuracy: {
        value: Math.round(winPct),
        winPct,
        bePct,
        losePct,
        wins,
        breakevens,
        losses,
      },
      setups,
      pairs,
      sessions,
      sessionTotal,
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trades, accounts, profileCapital, rangeKey, minuteTick, activeId])
}
