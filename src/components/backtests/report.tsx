import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ProjectionChart,
  SessionEdgeChart,
  SetupsChart,
  WeekdayEdgeChart,
  type ProjPoint,
  type WeekdayEdgeDatum,
} from './charts'
import { SESSION_LABELS } from '../../lib/trades'
import { effectiveR, moneyFor, type ComputedBacktestTrade } from '../../lib/backtests'
import type { BacktestStats, ModeStats } from '../../hooks/useBacktests'
import { fmtPF, toneOf } from './terminal'
import { useT } from '../../hooks/useT'

/* ─── Backtest report language ──────────────────────────────────────────
 * The set page reads as a RESEARCH REPORT, not a widget grid: frameless
 * sections split by hairlines, a typographic ledger with dotted leaders,
 * a clickable trade tape, and a Monte-Carlo projection. No Panel boxes,
 * no rounded-full bars — square marks only (house rules). */

export type Unit = 'R' | 'money'
type Translator = (key: string, vars?: Record<string, string | number>) => string

/* Hairline section header: TITLE ------------------------------- meta */
export function ReportSection({
  title,
  meta,
  children,
  className = '',
}: {
  title: string
  meta?: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
  return (
    <section
      className={[
        'relative overflow-hidden rounded-xl border border-ink-600 bg-ink-800 [[data-theme=light]_&]:bg-ink-700',
        'shadow-[0_20px_60px_-48px_rgba(0,0,0,0.8)]',
        className,
      ].join(' ')}
    >
      <div className="flex min-h-14 items-center gap-3 border-b border-[rgb(var(--overlay)/0.08)] px-4 py-3 sm:px-5">
        <span className="shrink-0 text-[12.5px] font-semibold uppercase tracking-[0.1em] text-ink-50">
          {title}
        </span>
        <span aria-hidden className="h-px flex-1 bg-[rgb(var(--overlay)/0.08)]" />
        {meta != null && (
          <span className="shrink-0 text-[11.5px] tabular-nums text-ink-200">{meta}</span>
        )}
      </div>
      <div className="p-4 sm:p-5">{children}</div>
    </section>
  )
}

/* ─── Verdict ───────────────────────────────────────────────────────── */

export function verdictOf(stats: BacktestStats, t: Translator): {
  word: string
  tone: string
  hint: string
} {
  const exp = stats.r.expectancy
  const pf = stats.r.profitFactor
  if (stats.count < 15) {
    return {
      word: t('bt.report.verdict.small'),
      tone: 'var(--color-ink-200)',
      hint: `${stats.count}/15 ${t('bt.report.verdict.needMore')}`,
    }
  }
  if (exp >= 0.15 && pf >= 1.3) return { word: t('bt.report.verdict.profitable'), tone: 'var(--color-up)', hint: t('bt.report.verdict.confirmed') }
  if (exp > 0.03) return { word: t('bt.report.verdict.marginal'), tone: 'var(--color-ink-100)', hint: t('bt.report.verdict.thin') }
  if (exp >= -0.03) return { word: t('bt.report.verdict.flat'), tone: 'var(--color-ink-200)', hint: t('bt.report.verdict.none') }
  return { word: t('bt.report.verdict.losing'), tone: 'var(--color-down)', hint: t('bt.report.verdict.negative') }
}

export function VerdictBand({
  stats,
  m,
  unit,
  fmtVal,
  className = '',
}: {
  stats: BacktestStats
  m: ModeStats
  unit: Unit
  fmtVal: (n: number) => string
  className?: string
}) {
  const { t } = useT()
  const v = verdictOf(stats, t)
  const outcomeSummary = [
    `${stats.wins} ${t('bt.report.verdict.positive')}`,
    ...(stats.bes > 0 ? [`${stats.bes} ${t('bt.report.verdict.neutral')}`] : []),
    `${stats.losses} ${t('bt.report.verdict.negativeOutcome')}`,
  ].join(' · ')

  return (
    <section
      className={[
        'relative overflow-hidden rounded-xl border border-ink-600 bg-ink-800 [[data-theme=light]_&]:bg-ink-700',
        'shadow-[0_24px_70px_-52px_rgba(0,0,0,0.9)]',
        className,
      ].join(' ')}
    >
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 h-px"
        style={{ background: `linear-gradient(90deg, ${toneOf(m.expectancy)}, transparent 58%)` }}
      />
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[rgb(var(--overlay)/0.08)] px-5 py-4">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.15em] text-ink-100">{t('bt.report.verdict.title')}</div>
          <div className="mt-1 text-[13px] leading-relaxed text-ink-100">{t('bt.report.verdict.subtitle')}</div>
        </div>
        <span
          className="rounded-md border px-2.5 py-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em]"
          style={{ color: v.tone, borderColor: 'color-mix(in srgb, currentColor 38%, transparent)' }}
        >
          {v.word}
        </span>
      </div>

      <div className="grid lg:grid-cols-[minmax(260px,0.9fr)_minmax(0,1.35fr)]">
        <div className="border-b border-[rgb(var(--overlay)/0.08)] p-5 lg:border-b-0 lg:border-r">
          <div className="text-[10.5px] font-semibold uppercase tracking-[0.15em] text-ink-100">
            {t('bt.report.expectancyTrade')}
          </div>
          <div className="mt-3 flex items-end gap-3">
            <span
              className="font-mono text-[42px] font-semibold leading-none tracking-[-0.045em] tabular-nums sm:text-[48px]"
              style={{ color: toneOf(m.expectancy) }}
            >
              {fmtVal(m.expectancy)}
            </span>
            <span className="pb-1 text-[12px] font-medium text-ink-100">{t('bt.report.verdict.perCompleted')}</span>
          </div>
          <div className="mt-3 max-w-sm text-[13px] leading-relaxed text-ink-100">{v.hint}</div>
        </div>

        <div className="grid grid-cols-2">
          <VerdictStat label={t('bt.report.winRate')} value={`${Math.round(stats.winRate)}%`} sub={outcomeSummary} />
          <VerdictStat label={t('bt.report.profitFactor')} value={fmtPF(m.profitFactor)} sub={t('bt.report.verdict.grossRatio')} />
          <VerdictStat
            label={t('bt.report.maxDrawdown')}
            value={unit === 'R' ? `−${m.maxDD.toFixed(1)}R` : `−${fmtVal(m.maxDD).replace(/^[+−-]/, '')}`}
            sub={unit === 'money' ? `${m.maxDDPct.toFixed(1)}% ${t('bt.report.verdict.ofCapital')}` : t('bt.report.verdict.peakToTrough')}
            color="var(--color-down)"
          />
          <VerdictStat label={t('bt.report.netResult')} value={fmtVal(m.sum)} sub={`${stats.count} ${t('bt.report.verdict.completedTrades')}`} color={toneOf(m.sum)} />
        </div>
      </div>
    </section>
  )
}

function VerdictStat({
  label,
  value,
  sub,
  color,
}: {
  label: string
  value: string
  sub: string
  color?: string
}) {
  return (
    <div
      className="min-w-0 border-b border-r border-[rgb(var(--overlay)/0.08)] px-4 py-4.5 even:border-r-0 [&:nth-last-child(-n+2)]:border-b-0 sm:px-5"
    >
      <div className="text-[10.5px] font-semibold uppercase tracking-[0.13em] text-ink-100">{label}</div>
      <div className="mt-2 font-mono text-[22px] font-semibold leading-none tabular-nums text-ink-50" style={color ? { color } : undefined}>
        {value}
      </div>
      <div className="mt-2 text-[11.5px] leading-snug text-ink-100">{sub}</div>
    </div>
  )
}

/* ─── Trade tape ────────────────────────────────────────────────────────
 * Chronological film-strip of closed trades: one tick per trade, height
 * scales with |R|, colour is the outcome. Click opens the trade. */

export function TradeTape({
  trades,
  onOpen,
}: {
  trades: ComputedBacktestTrade[]
  onOpen: (t: ComputedBacktestTrade) => void
}) {
  const { t: tr } = useT()
  const closed = useMemo(
    () => [...trades].filter((t) => t.status === 'closed').sort((a, b) => a.createdAt - b.createdAt),
    [trades],
  )
  if (closed.length === 0) return null
  return (
    <div className="flex min-h-11 flex-wrap items-end gap-[3px] rounded-lg border border-ink-600 bg-ink-900 px-3 py-2.5" aria-label={tr('bt.report.tradeSequence')}>
      {closed.map((t, i) => {
        const r = effectiveR(t)
        const h = 7 + Math.min(Math.abs(r), 3) * 5.5
        const col =
          t.effectiveResult === 'win'
            ? 'var(--color-up)'
            : t.effectiveResult === 'lose'
              ? 'var(--color-down)'
              : 'var(--color-ink-400)'
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => onOpen(t)}
            title={`#${i + 1} · ${t.symbol} · ${r > 0 ? '+' : ''}${r.toFixed(2)}R`}
            aria-label={`${tr('bt.report.trade')} ${i + 1}: ${t.symbol}, ${r.toFixed(2)}R`}
            className="group flex h-[24px] items-end px-[1px] focus:outline-none focus-visible:ring-1 focus-visible:ring-accent"
          >
            <span
              className="w-[5px] rounded-[1px] transition-[transform,opacity] group-hover:scale-y-110 group-hover:opacity-100"
              style={{ height: h, background: col, opacity: 0.82 }}
            />
          </button>
        )
      })}
    </div>
  )
}

/* ─── Ledger — dotted-leader stat rows, zero chrome ─────────────────── */

export interface LedgerRow {
  label: string
  value: string
  color?: string
}

export function Ledger({ rows, compact = false }: { rows: LedgerRow[]; compact?: boolean }) {
  return (
    <div className={compact ? 'grid grid-cols-1' : 'grid grid-cols-1 gap-x-8 sm:grid-cols-2'}>
      {rows.map((r) => (
        <div
          key={r.label}
          className="flex items-baseline justify-between gap-4 border-b border-[rgb(var(--overlay)/0.07)] py-3 last:border-b-0"
        >
          <span className="min-w-0 truncate text-[12px] font-semibold text-ink-50">{r.label}</span>
          <span
            className="shrink-0 font-mono text-[13.5px] font-semibold tabular-nums text-ink-50"
            style={r.color ? { color: r.color } : undefined}
          >
            {r.value}
          </span>
        </div>
      ))}
    </div>
  )
}

/* Setup matrix: compact comparative research, not a vertically growing list. */
interface SetupAgg {
  setup: string
  count: number
  wins: number
  losses: number
  sum: number
  grossWins: number
  grossLosses: number
}

export function SetupsBoard({
  trades,
  unit,
  fmtVal,
  fmtAxis,
  capital,
  defaultRiskPct,
}: {
  trades: ComputedBacktestTrade[]
  unit: Unit
  fmtVal: (n: number) => string
  fmtAxis: (n: number) => string
  capital: number
  defaultRiskPct: number
}) {
  const rows = useMemo(() => {
    const valueOf = (t: ComputedBacktestTrade) =>
      unit === 'R' ? effectiveR(t) : moneyFor(t, capital, defaultRiskPct)
    const map = new Map<string, SetupAgg>()
    const closed = [...trades]
      .filter((t) => t.status === 'closed')
      .sort((a, b) => a.createdAt - b.createdAt)
    for (const t of closed) {
      const key = t.setup?.trim() || '—'
      const e = map.get(key) ?? {
        setup: key,
        count: 0,
        wins: 0,
        losses: 0,
        sum: 0,
        grossWins: 0,
        grossLosses: 0,
      }
      e.count++
      if (t.effectiveResult === 'win') e.wins++
      if (t.effectiveResult === 'lose') e.losses++
      const value = valueOf(t)
      e.sum += value
      if (value > 0) e.grossWins += value
      if (value < 0) e.grossLosses += Math.abs(value)
      map.set(key, e)
    }
    return [...map.values()]
      .map((row) => ({
        ...row,
        expectancy: row.sum / row.count,
        profitFactor: row.grossLosses > 0 ? row.grossWins / row.grossLosses : Number.POSITIVE_INFINITY,
      }))
      .sort((a, b) => b.expectancy - a.expectancy || b.count - a.count)
  }, [trades, unit, capital, defaultRiskPct])

  if (rows.length === 0) return <p className="font-mono text-[12px] text-ink-100">—</p>

  return <SetupsChart rows={rows} format={fmtVal} formatAxis={fmtAxis} />
}
/* ─── Session / weekday splits ──────────────────────────────────────── */

interface SplitRow {
  key: string
  label: string
  count: number
  wins: number
  losses: number
  winRate: number
  sum: number
  expectancy: number
  profitFactor: number
}

const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const

export function SessionSplit({
  trades,
  unit,
  capital,
  defaultRiskPct,
  fmtVal,
  fmtAxis,
  by,
}: {
  trades: ComputedBacktestTrade[]
  unit: Unit
  capital: number
  defaultRiskPct: number
  fmtVal: (n: number) => string
  fmtAxis?: (n: number) => string
  by: 'session' | 'weekday'
}) {
  const { t } = useT()
  const rows = useMemo<SplitRow[]>(() => {
    const valueOf = (trade: ComputedBacktestTrade) =>
      unit === 'R' ? effectiveR(trade) : moneyFor(trade, capital, defaultRiskPct)
    const aggregate = new Map<string, {
      count: number
      wins: number
      losses: number
      sum: number
      grossWins: number
      grossLosses: number
    }>()

    for (const trade of trades) {
      if (trade.status !== 'closed') continue
      let key: string | null = null
      if (by === 'session') key = trade.session ?? null
      else {
        const date = new Date(`${trade.date}T12:00:00`)
        if (!Number.isNaN(date.getTime())) key = WEEKDAYS[(date.getDay() + 6) % 7]
      }
      if (!key) continue

      const entry = aggregate.get(key) ?? {
        count: 0,
        wins: 0,
        losses: 0,
        sum: 0,
        grossWins: 0,
        grossLosses: 0,
      }
      const value = valueOf(trade)
      entry.count++
      if (trade.effectiveResult === 'win') entry.wins++
      if (trade.effectiveResult === 'lose') entry.losses++
      entry.sum += value
      if (value > 0) entry.grossWins += value
      if (value < 0) entry.grossLosses += Math.abs(value)
      aggregate.set(key, entry)
    }

    const order = by === 'session' ? Object.keys(SESSION_LABELS) : WEEKDAYS
    const result = order
      .filter((key) => aggregate.has(key))
      .map((key) => {
        const entry = aggregate.get(key)!
        return {
          key,
          label: by === 'session' ? t(`session.${key}`) : t(`bt.weekday.${key}`),
          count: entry.count,
          wins: entry.wins,
          losses: entry.losses,
          winRate: entry.wins + entry.losses > 0
            ? Math.round((entry.wins / (entry.wins + entry.losses)) * 100)
            : 0,
          sum: entry.sum,
          expectancy: entry.sum / entry.count,
          profitFactor: entry.grossLosses > 0
            ? entry.grossWins / entry.grossLosses
            : Number.POSITIVE_INFINITY,
        }
      })

    return by === 'session'
      ? result.sort((a, b) => b.sum - a.sum)
      : result
  }, [trades, unit, capital, defaultRiskPct, by, t])

  const weekdayRows = useMemo<WeekdayEdgeDatum[]>(() => {
    if (by !== 'weekday') return []
    const valueOf = (trade: ComputedBacktestTrade) =>
      unit === 'R' ? effectiveR(trade) : moneyFor(trade, capital, defaultRiskPct)
    const daily = new Map<string, Map<string, {
      count: number
      wins: number
      losses: number
      sum: number
    }>>()

    for (const trade of trades) {
      if (trade.status !== 'closed') continue
      const date = new Date(`${trade.date}T12:00:00`)
      if (Number.isNaN(date.getTime())) continue
      const key = WEEKDAYS[(date.getDay() + 6) % 7]
      const byDate = daily.get(key) ?? new Map()
      const entry = byDate.get(trade.date) ?? { count: 0, wins: 0, losses: 0, sum: 0 }
      entry.count++
      if (trade.effectiveResult === 'win') entry.wins++
      if (trade.effectiveResult === 'lose') entry.losses++
      entry.sum += valueOf(trade)
      byDate.set(trade.date, entry)
      daily.set(key, byDate)
    }

    return rows.map((row) => {
      let cumulative = 0
      const days = [...(daily.get(row.key)?.entries() ?? [])]
        .sort(([dateA], [dateB]) => dateA.localeCompare(dateB))
        .map(([date, day]) => {
          cumulative += day.sum
          return { date, ...day, cumulative }
        })
      return { ...row, days }
    })
  }, [by, rows, trades, unit, capital, defaultRiskPct])

  if (rows.length === 0) return <p className="font-mono text-[12px] text-ink-100">—</p>
  if (by === 'session') {
    return <SessionEdgeChart rows={rows} format={fmtVal} formatAxis={fmtAxis ?? fmtVal} />
  }
  return <WeekdayEdgePanel rows={weekdayRows} fmtVal={fmtVal} />
}

function WeekdayEdgePanel({
  rows,
  fmtVal,
}: {
  rows: WeekdayEdgeDatum[]
  fmtVal: (n: number) => string
}) {
  const { t } = useT()
  const ranked = [...rows].sort((a, b) => b.sum - a.sum)
  const best = ranked[0]
  const weakest = ranked[ranked.length - 1]
  const allDays = rows.flatMap((row) => row.days)
  const activeWeeks = new Set(
    allDays.map((day) => {
      const date = new Date(`${day.date}T12:00:00`)
      date.setDate(date.getDate() - ((date.getDay() + 6) % 7))
      return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
    }),
  ).size
  const tradeCount = rows.reduce((sum, row) => sum + row.count, 0)

  return (
    <div>
      <div className="grid gap-2 sm:grid-cols-3">
        <WeekdaySignal
          label={t('bt.report.weekday.best')}
          value={best?.label ?? '—'}
          detail={best ? `${fmtVal(best.sum)} · ${best.count} ${t('bt.report.trades')}` : '—'}
          color={best ? toneOf(best.sum) : undefined}
        />
        <WeekdaySignal
          label={t('bt.report.weekday.weakest')}
          value={weakest?.label ?? '—'}
          detail={weakest ? `${fmtVal(weakest.sum)} · ${weakest.count} ${t('bt.report.trades')}` : '—'}
          color={weakest ? toneOf(weakest.sum) : undefined}
        />
        <WeekdaySignal
          label={t('bt.report.weekday.distance')}
          value={`${activeWeeks} ${t('bt.report.weekday.weeksShort')}`}
          detail={`${allDays.length} ${t('bt.report.weekday.activeDays')} · ${tradeCount} ${t('bt.report.trades')}`}
          color="var(--color-accent)"
        />
      </div>
      <div className="mt-4 rounded-lg border border-[rgb(var(--overlay)/0.07)] bg-ink-900 px-2 pt-2">
        <WeekdayEdgeChart rows={rows} format={fmtVal} height={Math.max(270, 92 + rows.length * 34)} />
      </div>
    </div>
  )
}

function WeekdaySignal({
  label,
  value,
  detail,
  color,
}: {
  label: string
  value: string
  detail: string
  color?: string
}) {
  return (
    <div className="relative overflow-hidden rounded-lg border border-[rgb(var(--overlay)/0.08)] bg-ink-900 px-3.5 py-3">
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 w-0.5"
        style={{ background: color ?? 'var(--color-ink-400)' }}
      />
      <div className="text-[9.5px] font-semibold uppercase tracking-[0.13em] text-ink-100">{label}</div>
      <div className="mt-1.5 truncate text-[15px] font-semibold text-ink-50">{value}</div>
      <div className="mt-1 font-mono text-[11px] font-semibold tabular-nums" style={color ? { color } : undefined}>
        {detail}
      </div>
    </div>
  )
}
/* ─── Monte-Carlo projection ────────────────────────────────────────────
 * Resamples the set's OWN R distribution: 240 runs × 100 trades, seeded so
 * the picture is stable across renders. Median path + p10–p90 band — "if
 * you keep trading exactly this system". Dashed line: it's a hypothesis,
 * not data. */

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function Projection({
  rs,
  scale,
  fmtVal,
  fmtAxis,
  horizon = 100,
}: {
  rs: number[]
  /* R → display units (1 for R mode, capital·risk% for money). */
  scale: number
  fmtVal: (n: number) => string
  fmtAxis: (n: number) => string
  horizon?: number
}) {
  const { t } = useT()
  const proj = useMemo(() => {
    if (rs.length < 5) return null
    const RUNS = 240
    const rnd = mulberry32(0x5eed ^ (rs.length * 7919))
    // paths[step][run] — cumulative sums
    const perStep: number[][] = Array.from({ length: horizon }, () => new Array<number>(RUNS))
    for (let run = 0; run < RUNS; run++) {
      let cum = 0
      for (let i = 0; i < horizon; i++) {
        cum += rs[Math.floor(rnd() * rs.length)]
        perStep[i][run] = cum
      }
    }
    const q = (arr: number[], p: number) => {
      const idx = Math.min(arr.length - 1, Math.max(0, Math.round(p * (arr.length - 1))))
      return arr[idx]
    }
    const points: ProjPoint[] = [{ i: 0, p10: 0, spread: 0, p50: 0 }]
    for (let i = 0; i < horizon; i++) {
      const sorted = [...perStep[i]].sort((a, b) => a - b)
      const p10 = q(sorted, 0.1) * scale
      const p90 = q(sorted, 0.9) * scale
      points.push({ i: i + 1, p10, spread: p90 - p10, p50: q(sorted, 0.5) * scale })
    }
    const last = points[points.length - 1]
    return { points, median: last.p50, p10: last.p10, p90: last.p10 + last.spread }
  }, [rs, scale, horizon])

  if (!proj) {
    return (
      <p className="font-mono text-[11.5px] leading-relaxed text-ink-300">
        {t('bt.report.projection.needFive')}
      </p>
    )
  }

  return (
    <div className="relative">
      <div className="group absolute right-0 top-0 z-20">
        <button
          type="button"
          aria-label={t('bt.report.projection.infoAria')}
          aria-describedby="forward-projection-help"
          className="flex h-7 w-7 items-center justify-center rounded-md border border-ink-500 bg-ink-800 font-mono text-[13px] font-bold italic text-ink-50 shadow-sm transition-colors hover:border-accent hover:text-accent focus:outline-none focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/30"
        >
          i
        </button>
        <div
          id="forward-projection-help"
          role="tooltip"
          className="pointer-events-none absolute right-0 top-9 w-[min(320px,calc(100vw-64px))] translate-y-1 rounded-lg border border-ink-500 bg-ink-900 p-4 opacity-0 shadow-[0_18px_50px_rgba(0,0,0,0.38)] transition duration-150 group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:translate-y-0 group-focus-within:opacity-100"
        >
          <div className="text-[12px] font-bold uppercase tracking-[0.08em] text-ink-50">{t('bt.report.projection.infoTitle')}</div>
          <p className="mt-2 text-[11.5px] font-medium leading-relaxed text-ink-100">
            {t('bt.report.projection.infoBody1')}
          </p>
          <p className="mt-2 text-[11.5px] font-medium leading-relaxed text-ink-100">
            {t('bt.report.projection.infoBody2')}
          </p>
          <p className="mt-2 text-[11.5px] font-semibold leading-relaxed text-ink-50">
            {t('bt.report.projection.infoBody3')}
          </p>
        </div>
      </div>

      <ProjectionChart points={proj.points} format={fmtVal} formatAxis={fmtAxis} />
      <div className="mt-3 grid grid-cols-3 gap-2 font-mono tabular-nums">
        <ProjectionStat label={t('bt.report.projection.median')} value={fmtVal(proj.median)} color={toneOf(proj.median)} />
        <ProjectionStat label={t('bt.report.projection.p10')} value={fmtVal(proj.p10)} color={toneOf(proj.p10)} />
        <ProjectionStat label={t('bt.report.projection.p90')} value={fmtVal(proj.p90)} color={toneOf(proj.p90)} />
      </div>
    </div>
  )
}

function ProjectionStat({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="rounded-lg border border-ink-600 bg-ink-900 px-3 py-2.5">
      <div className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-ink-50">{label}</div>
      <div className="mt-1.5 text-[13.5px] font-bold" style={{ color }}>{value}</div>
    </div>
  )
}

/* ─── Inline spec field — underline appears only on hover/focus ─────── */

export function SpecNum({
  value,
  onCommit,
  width = '7ch',
  min = 0,
}: {
  value: number
  onCommit: (n: number) => void
  width?: string
  min?: number
}) {
  const [draft, setDraft] = useState(String(value))
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const commitRef = useRef(onCommit)
  commitRef.current = onCommit

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current)
    setDraft(String(value))
  }, [value])
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])

  const push = (v: string) => {
    setDraft(v)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      const n = parseFloat(v)
      if (Number.isFinite(n)) commitRef.current(Math.max(min, n))
    }, 500)
  }

  return (
    <input
      type="number"
      step="any"
      value={draft}
      onChange={(e) => push(e.target.value)}
      onBlur={() => {
        const n = parseFloat(draft)
        if (!Number.isFinite(n)) setDraft(String(value))
      }}
      style={{ width }}
      /* Sized and coloured like the data it is — the caret and the focus
       * underline carry the "editable" signal, not a dim washed-out grey. */
      className="border-b border-transparent bg-transparent font-mono text-[15px] font-medium tabular-nums text-ink-50 outline-none transition-colors [appearance:textfield] focus:border-accent [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
    />
  )
}
