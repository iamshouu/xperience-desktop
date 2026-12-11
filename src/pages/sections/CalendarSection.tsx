import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, Clock3, X } from 'lucide-react'
import Card from '../../components/Card'
import AccountFilter from '../../components/AccountFilter'
import TickerLogo from '../../components/TickerLogo'
import { useT } from '../../hooks/useT'
import { useTheme } from '../../hooks/useTheme'
import { useTrades } from '../../hooks/useTrades'
import { useAccounts } from '../../hooks/useAccounts'
import { useProfile } from '../../hooks/useProfile'
import { pnlFor } from '../../hooks/useDashboardData'
import { formatMoney } from '../../lib/profile'
import { localeOf } from '../../lib/i18n'
import type { ComputedTrade } from '../../lib/trades'

const DOWS_RU = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']
const DOWS_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

interface DayAgg {
  pnl: number
  pct: number
  trades: number
  wins: number
  losses: number
}

function localKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}


export default function CalendarSection() {
  const { t, lang } = useT()
  const { theme } = useTheme()
  const light = theme === 'light'
  const locale = localeOf(lang)
  const DOWS = lang === 'ru' ? DOWS_RU : DOWS_EN
  const trades = useTrades()
  const accounts = useAccounts()
  const [profile] = useProfile()
  const currency = profile.currency

  const [display, setDisplay] = useState<'money' | 'pct'>('money')
  const [range, setRange] = useState<'month' | 'quarter' | 'year'>('month')
  const [accountFilter, setAccountFilter] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)
  const [viewOverride, setViewOverride] = useState<{ year: number; month: number } | null>(null)
  const selectedPanelRef = useRef<HTMLDivElement>(null)

  const [, setMinuteTick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setMinuteTick((v) => v + 1), 60_000)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    if (!selected || !window.matchMedia('(max-width: 1023px)').matches) return
    const frame = requestAnimationFrame(() => {
      selectedPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
    return () => cancelAnimationFrame(frame)
  }, [selected])

  const capFor = useMemo(() => {
    const m = new Map(accounts.map((a) => [a.id, a.capital]))
    return (tr: ComputedTrade) => (tr.accountId ? m.get(tr.accountId) : null) ?? profile.capital
  }, [accounts, profile.capital])

  const byDay = useMemo(() => {
    const map = new Map<string, DayAgg>()
    for (const tr of trades) {
      if (tr.status !== 'closed') continue
      if (accountFilter && tr.accountId !== accountFilter) continue
      let a = map.get(tr.date)
      if (!a) {
        a = { pnl: 0, pct: 0, trades: 0, wins: 0, losses: 0 }
        map.set(tr.date, a)
      }
      const cap = capFor(tr)
      const p = pnlFor(tr, cap) ?? 0
      a.pnl += p
      a.pct += cap > 0 ? (p / cap) * 100 : 0
      a.trades += 1
      if (tr.effectiveResult === 'win') a.wins++
      else if (tr.effectiveResult === 'lose') a.losses++
    }
    return map
  }, [trades, capFor, accountFilter])

  const initialView = useMemo(() => {
    const dates = trades.filter((t) => t.status === 'closed').map((t) => t.date)
    const latest = dates.length ? dates.reduce((a, b) => (a > b ? a : b)) : null
    const ref = latest ? new Date(latest + 'T00:00:00') : new Date()
    return { year: ref.getFullYear(), month: ref.getMonth() }
  }, [trades])

  const view = viewOverride ?? initialView
  const goMonth = (delta: number) => {
    const d = new Date(view.year, view.month + delta, 1)
    setViewOverride({ year: d.getFullYear(), month: d.getMonth() })
    setSelected(null)
  }
  const goToday = () => {
    const d = new Date()
    setViewOverride({ year: d.getFullYear(), month: d.getMonth() })
    setSelected(null)
  }

  const todayKey = localKey(new Date())

  const { cells, weeks, summary } = useMemo(() => {
    const first = new Date(view.year, view.month, 1)
    const daysInMonth = new Date(view.year, view.month + 1, 0).getDate()
    const startDow = (first.getDay() + 6) % 7
    type Cell = { day: number; key: string; agg: DayAgg | undefined } | null
    const cells: Cell[] = []
    for (let i = 0; i < startDow; i++) cells.push(null)
    for (let d = 1; d <= daysInMonth; d++) {
      const key = localKey(new Date(view.year, view.month, d))
      cells.push({ day: d, key, agg: byDay.get(key) })
    }
    while (cells.length % 7 !== 0) cells.push(null)

    const weeks: { pnl: number; pct: number }[] = []
    for (let i = 0; i < cells.length; i += 7) {
      let pnl = 0
      let pct = 0
      for (let j = i; j < i + 7; j++) {
        const c = cells[j]
        if (c?.agg) {
          pnl += c.agg.pnl
          pct += c.agg.pct
        }
      }
      weeks.push({ pnl, pct })
    }

    let net = 0
    let netPct = 0
    let winDays = 0
    let loseDays = 0
    let tradesCount = 0
    let wins = 0
    let losses = 0
    let daysTraded = 0
    let best: { key: string; pnl: number } | null = null
    let worst: { key: string; pnl: number } | null = null
    let maxAbs = 1
    let maxAbsPct = 0.01
    for (const c of cells) {
      if (!c?.agg) continue
      const a = c.agg
      net += a.pnl
      netPct += a.pct
      tradesCount += a.trades
      wins += a.wins
      losses += a.losses
      daysTraded++
      if (a.pnl > 0) winDays++
      else if (a.pnl < 0) loseDays++
      if (!best || a.pnl > best.pnl) best = { key: c.key, pnl: a.pnl }
      if (!worst || a.pnl < worst.pnl) worst = { key: c.key, pnl: a.pnl }
      if (Math.abs(a.pnl) > maxAbs) maxAbs = Math.abs(a.pnl)
      if (Math.abs(a.pct) > maxAbsPct) maxAbsPct = Math.abs(a.pct)
    }
    const winRate = wins + losses > 0 ? (wins / (wins + losses)) * 100 : 0
    return {
      cells,
      weeks,
      summary: { net, netPct, winDays, loseDays, tradesCount, winRate, best, worst, daysTraded, maxAbs, maxAbsPct },
    }
  }, [view, byDay])

  const yearData = useMemo(() => {
    const y = view.year
    const months = Array.from({ length: 12 }, () => ({
      net: 0, pct: 0, winDays: 0, loseDays: 0, trades: 0, wins: 0, losses: 0, days: 0,
    }))
    let maxAbs = 1
    let maxAbsPct = 0.01
    for (const [key, a] of byDay) {
      const d = new Date(key + 'T00:00:00')
      if (d.getFullYear() !== y) continue
      const m = months[d.getMonth()]
      m.net += a.pnl
      m.pct += a.pct
      m.trades += a.trades
      m.wins += a.wins
      m.losses += a.losses
      m.days++
      if (a.pnl > 0) m.winDays++
      else if (a.pnl < 0) m.loseDays++
      if (Math.abs(a.pnl) > maxAbs) maxAbs = Math.abs(a.pnl)
      if (Math.abs(a.pct) > maxAbsPct) maxAbsPct = Math.abs(a.pct)
    }
    const sum = (k: 'net' | 'pct' | 'winDays' | 'loseDays' | 'trades' | 'wins' | 'losses') =>
      months.reduce((s, m) => s + m[k], 0)
    const wins = sum('wins')
    const losses = sum('losses')
    return {
      months,
      maxAbs,
      maxAbsPct,
      net: sum('net'),
      pct: sum('pct'),
      winDays: sum('winDays'),
      loseDays: sum('loseDays'),
      trades: sum('trades'),
      winRate: wins + losses > 0 ? (wins / (wins + losses)) * 100 : 0,
    }
  }, [view.year, byDay])

  const stepRange = (delta: number) => {
    if (range === 'month') {
      goMonth(delta)
    } else {
      setViewOverride({ year: view.year + delta, month: view.month })
      setSelected(null)
    }
  }

  const selectedTrades = useMemo(
    () =>
      selected
        ? trades
            .filter((tr) => tr.date === selected && tr.status === 'closed')
            .sort((a, b) => a.createdAt - b.createdAt)
        : [],
    [selected, trades],
  )
  const selectedAgg = selected ? byDay.get(selected) : undefined

  const activity = useMemo(() => {
    const scoped = accountFilter
      ? trades.filter((tr) => tr.accountId === accountFilter)
      : trades
    const recencyKey = (tr: ComputedTrade) =>
      `${tr.exitDate ?? tr.date}T${tr.exitTime ?? tr.entryTime ?? '23:59'}-${String(tr.createdAt).padStart(16, '0')}`
    const open = scoped
      .filter((tr) => tr.status === 'open')
      .sort((a, b) => recencyKey(b).localeCompare(recencyKey(a)))
    const recent = scoped
      .filter((tr) => tr.status === 'closed')
      .sort((a, b) => recencyKey(b).localeCompare(recencyKey(a)))
    return {
      openPositions: open.slice(0, 4),
      recentTrades: recent.slice(0, 4),
      openTotal: open.length,
      openRiskPct: open.reduce((sum, tr) => sum + (tr.riskPct ?? 0), 0),
    }
  }, [trades, accountFilter])

  const signed = (n: number) =>
    `${n > 0 ? '+' : n < 0 ? '−' : ''}${formatMoney(Math.abs(n), currency)}`
  const signedCompact = (n: number) =>
    `${n > 0 ? '+' : n < 0 ? '−' : ''}${formatMoney(Math.round(Math.abs(n)), currency)}`
  const dayShort = (key: string) =>
    new Date(key + 'T00:00:00').toLocaleDateString(locale, { day: 'numeric', month: 'short' })
  const tradeDate = (tr: ComputedTrade) => dayShort(tr.exitDate ?? tr.date)
  const pctStr = (p: number) => `${p > 0 ? '+' : p < 0 ? '−' : ''}${Math.abs(p).toFixed(2)}%`
  const valFull = (pnl: number, pct: number) => (display === 'money' ? signed(pnl) : pctStr(pct))
  const valCompact = (pnl: number, pct: number) =>
    display === 'money' ? signedCompact(pnl) : pctStr(pct)
  const valMobile = (pnl: number, pct: number) => {
    if (display === 'pct') {
      const sign = pct > 0 ? '+' : pct < 0 ? '−' : ''
      return `${sign}${Math.abs(pct).toFixed(1)}%`
    }
    const sign = pnl > 0 ? '+' : pnl < 0 ? '−' : ''
    const abs = Math.abs(pnl)
    const compact = abs >= 1000 ? `${Math.round(abs / 1000)}k` : String(Math.round(abs))
    return `${sign}${compact}`
  }
  const UP_RGB = light ? '21,163,74' : '16,183,127'
  const DOWN_RGB = light ? '220,38,38' : '239,67,67'
  // Break-even days (traded, but net zero) get a calm NEUTRAL tint so they read
  // as "I traded here" instead of looking empty. Gray on both themes — matches
  // the journal B/E badge (the old gold/amber tint is retired).
  const BE_RGB = light ? '106,113,124' : '144,144,154'
  const dayVal = (agg: DayAgg) => (display === 'money' ? agg.pnl : agg.pct)
  const cellBg = (agg: DayAgg) => {
    const v = dayVal(agg)
    if (v === 0) {
      const alpha = light ? 0.11 : 0.14
      return `linear-gradient(rgba(${BE_RGB},${alpha}), rgba(${BE_RGB},${alpha})), var(--color-card)`
    }
    const max = display === 'money' ? summary.maxAbs : summary.maxAbsPct
    const k = Math.min((light ? 0.075 : 0.1) + (Math.abs(v) / max) * (light ? 0.1 : 0.13), light ? 0.18 : 0.23)
    const rgb = agg.pnl > 0 ? UP_RGB : DOWN_RGB
    return `linear-gradient(rgba(${rgb},${k}), rgba(${rgb},${k})), var(--color-card)`
  }
  const cellGlow = (agg: DayAgg, strong: boolean) => {
    const v = dayVal(agg)
    const rgb = v === 0 ? BE_RGB : agg.pnl > 0 ? UP_RGB : DOWN_RGB
    const inset = `inset 0 0 0 1px rgba(${rgb},${light ? 0.12 : 0.16})`
    return strong
      ? `${inset}, 0 8px 20px rgba(0,0,0,${light ? 0.1 : 0.24})`
      : inset
  }
  const miniBg = (agg: DayAgg) => {
    const v = dayVal(agg)
    if (v === 0) return `rgba(${BE_RGB},${light ? 0.3 : 0.34})`
    const max = display === 'money' ? yearData.maxAbs : yearData.maxAbsPct
    const k = Math.min(0.14 + (Math.abs(v) / max) * 0.66, 0.85)
    return `rgba(${agg.pnl > 0 ? UP_RGB : DOWN_RGB},${k.toFixed(3)})`
  }
  const drillToDay = (yr: number, mo: number, key: string) => {
    setViewOverride({ year: yr, month: mo })
    setSelected(key)
    setRange('month')
  }

  const monthLabel = (() => {
    const s = new Date(view.year, view.month, 1).toLocaleDateString(locale, {
      month: 'long',
      year: 'numeric',
    })
    return s.charAt(0).toUpperCase() + s.slice(1)
  })()

  const weekCount = cells.length / 7
  const navLabel = range === 'month' ? monthLabel : String(view.year)

  return (
    <div className="pt-14 pb-8">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div>
          <h1 className="text-[32px] font-semibold leading-[0.96] tracking-[-0.04em] text-ink-50 sm:text-[38px] lg:text-[42px]">
            {t('cal.title')}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {accounts.length > 1 && (
            <AccountFilter
              accounts={accounts}
              value={accountFilter}
              onChange={setAccountFilter}
              allLabel={t('cal.allAccounts')}
            />
          )}
          <div className="xp-segmented flex items-center gap-1 rounded-lg border border-[rgb(var(--overlay)/0.08)] bg-[rgb(var(--overlay)/0.02)] p-1">
            <button
              type="button"
              onClick={() => stepRange(-1)}
              className="flex h-7 w-7 items-center justify-center rounded-md text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.05)] hover:text-ink-50"
              aria-label={t('cal.prevRange')}
            >
              <ChevronLeft size={15} />
            </button>
            <span className="min-w-[120px] text-center text-[13px] font-medium text-ink-50">
              {navLabel}
            </span>
            <button
              type="button"
              onClick={() => stepRange(1)}
              className="flex h-7 w-7 items-center justify-center rounded-md text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.05)] hover:text-ink-50"
              aria-label={t('cal.nextRange')}
            >
              <ChevronRight size={15} />
            </button>
          </div>
          <button
            type="button"
            onClick={goToday}
            className="rounded-lg border border-[rgb(var(--overlay)/0.08)] bg-[rgb(var(--overlay)/0.02)] px-3 py-1.5 text-[12px] text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.05)] hover:text-ink-50"
          >
            {t('cal.today')}
          </button>
          <div className="xp-segmented flex items-center rounded-lg border border-[rgb(var(--overlay)/0.08)] bg-[rgb(var(--overlay)/0.02)] p-0.5">
            {(['month', 'quarter', 'year'] as const).map((r) => {
              const active = range === r
              return (
                <button aria-pressed={active}
                  key={r}
                  type="button"
                  onClick={() => { setRange(r); setSelected(null) }}
                  className={[
                    'rounded-md px-2.5 py-1 text-[12px] font-medium uppercase transition-colors',
                    active ? 'bg-[rgb(var(--overlay)/0.10)] text-ink-50' : 'text-ink-100 hover:text-ink-100',
                  ].join(' ')}
                >
                  {r[0]}
                </button>
              )
            })}
          </div>
          <div className="xp-segmented flex items-center rounded-lg border border-[rgb(var(--overlay)/0.08)] bg-[rgb(var(--overlay)/0.02)] p-0.5">
            {(['money', 'pct'] as const).map((m) => {
              const active = display === m
              return (
                <button aria-pressed={active}
                  key={m}
                  type="button"
                  onClick={() => setDisplay(m)}
                  className={[
                    'rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors',
                    active ? 'bg-[rgb(var(--overlay)/0.10)] text-ink-50' : 'text-ink-100 hover:text-ink-100',
                  ].join(' ')}
                >
                  {m === 'money' ? currency : '%'}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {range === 'month' && (
      <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-[minmax(0,1fr)_330px] xl:grid-cols-[minmax(0,1fr)_350px]">
        <Card className="p-3 sm:p-4" noHover>
          <div className="mb-2 grid grid-cols-7 gap-1.5 text-center xl:grid-cols-8">
            {DOWS.map((d) => (
              <div key={d} className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-200">
                {d}
              </div>
            ))}
            <div className="hidden text-[12px] font-semibold uppercase tracking-[0.08em] text-ink-100 xl:block">{t('cal.week')}</div>
          </div>

          <div className="grid auto-rows-[76px] grid-cols-7 gap-1.5 sm:auto-rows-[88px] lg:auto-rows-[82px] xl:grid-cols-8 xl:auto-rows-[88px]">
            {Array.from({ length: weekCount }).map((_, w) => (
              <Fragment key={w}>
                {cells.slice(w * 7, w * 7 + 7).map((c, i) => {
                  if (!c) return <div key={i} className="h-full rounded-lg bg-[rgb(var(--overlay)/0.012)]" />
                  const a = c.agg
                  const isToday = c.key === todayKey
                  const isSel = selected === c.key
                  const isHov = hovered === c.key
                  const isActive = isHov || isSel
                  return (
                    <button
                      key={i}
                      type="button"
                      disabled={!a}
                      data-calendar-cell="day"
                      onMouseEnter={() => a && setHovered(c.key)}
                      onMouseLeave={() => setHovered((h) => (h === c.key ? null : h))}
                      onClick={() => a && setSelected((s) => (s === c.key ? null : c.key))}
                      aria-label={a ? `${c.day} · ${signed(a.pnl)} · ${a.trades}` : undefined}
                      style={{
                        background: a ? cellBg(a) : undefined,
                        boxShadow: a ? cellGlow(a, isActive) : undefined,
                        transform: isActive ? 'translateY(-2px)' : undefined,
                        zIndex: isActive ? 5 : undefined,
                      }}
                      className={[
                        'relative flex h-full min-w-0 flex-col overflow-hidden rounded-lg border p-1 text-left sm:p-2',
                        'transition-[transform,box-shadow,border-color] duration-200 ease-out',
                        isSel
                          ? 'border-accent ring-1 ring-accent/40'
                          : isHov
                            ? 'border-[rgb(var(--overlay)/0.22)]'
                            : 'border-[rgb(var(--overlay)/0.05)]',
                        a ? 'cursor-pointer' : 'cursor-default',
                      ].join(' ')}
                    >
                      <span
                        className={[
                          'text-[11px] font-medium leading-none transition-colors',
                          isToday
                            ? 'flex h-4 w-4 items-center justify-center rounded-full bg-accent font-semibold text-ink-950'
                            : a
                              ? isActive ? 'text-ink-50' : 'text-ink-100'
                              : 'text-ink-100',
                        ].join(' ')}
                      >
                        {c.day}
                      </span>
                      {a && (
                        <div className="mt-auto w-full min-w-0 rounded-md border border-[rgb(var(--overlay)/0.13)] bg-[rgb(var(--surface)/0.76)] px-0.5 py-1.5 text-center sm:px-1.5 sm:py-2">
                          <div
                            className={[
                              'truncate text-[10px] font-bold leading-none tracking-[-0.01em] tabular-nums sm:text-[14px]',
                              a.pnl > 0 ? 'text-up' : a.pnl < 0 ? 'text-down' : 'text-ink-100',
                            ].join(' ')}
                          >
                            <span className="sm:hidden">{valMobile(a.pnl, a.pct)}</span>
                            <span className="hidden sm:inline">{valCompact(a.pnl, a.pct)}</span>
                          </div>
                          <div className="mt-1 whitespace-nowrap text-[9px] font-medium leading-none text-ink-100 sm:text-[11px]">
                            <span className="font-bold tabular-nums text-ink-50">{a.trades}</span> {t('cal.positionsShort')}
                          </div>
                        </div>
                      )}
                    </button>
                  )
                })}
                <div
                  className="hidden h-full min-w-0 flex-col items-center justify-center overflow-hidden rounded-lg border border-[rgb(var(--overlay)/0.05)] bg-[rgb(var(--overlay)/0.02)] px-1.5 text-center transition-opacity duration-200 xl:flex"
                >
                  <span
                    className={[
                      'w-full truncate font-mono text-[14px] font-semibold leading-tight tracking-[-0.015em] tabular-nums',
                      weeks[w].pnl > 0 ? 'text-up' : weeks[w].pnl < 0 ? 'text-down' : 'text-ink-100',
                    ].join(' ')}
                  >
                    {weeks[w].pnl !== 0 ? valCompact(weeks[w].pnl, weeks[w].pct) : '—'}
                  </span>
                </div>
              </Fragment>
            ))}
          </div>
        </Card>

        <div className="space-y-3">
          {selected && selectedAgg && (
            <div ref={selectedPanelRef} className="scroll-mt-20" aria-live="polite">
              <Card
                variant="elevated"
                className="border-[var(--color-ink-500)] p-4 sm:p-5"
                noHover
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.13em] text-ink-200">
                      <CalendarDays size={14} strokeWidth={1.75} />
                      {t('cal.selectedDay')}
                    </div>
                    <h2 className="mt-2 text-[22px] font-semibold leading-tight tracking-[-0.03em] text-ink-50">
                      {new Date(selected + 'T00:00:00').toLocaleDateString(locale, {
                        day: 'numeric',
                        month: 'long',
                        weekday: 'long',
                      })}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelected(null)}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink-200 transition-colors hover:bg-[var(--color-card)] hover:text-ink-50"
                    aria-label={t('common.close')}
                  >
                    <X size={15} />
                  </button>
                </div>

                <div className="mt-4 flex items-end justify-between gap-4 border-y border-[var(--color-border)] py-3.5">
                  <div>
                    <div className="text-[11px] font-medium text-ink-200">{t('cal.trades')}</div>
                    <div className="mt-1 font-mono text-[20px] font-semibold leading-none tabular-nums text-ink-50">
                      {selectedTrades.length}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] font-medium text-ink-200">{t('cal.net')}</div>
                    <div
                      className={[
                        'mt-1 font-mono text-[20px] font-semibold leading-none tabular-nums',
                        selectedAgg.pnl > 0 ? 'text-up' : selectedAgg.pnl < 0 ? 'text-down' : 'text-ink-50',
                      ].join(' ')}
                    >
                      {signed(selectedAgg.pnl)}
                    </div>
                  </div>
                </div>

                <div className="mt-3 space-y-2">
                  {selectedTrades.map((tr) => {
                    const p = pnlFor(tr, capFor(tr)) ?? 0
                    return (
                      <Link
                        key={tr.id}
                        to={`/app/trades/${tr.id}`}
                        className="group flex items-center justify-between gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-3 py-2.5 transition-colors hover:border-[var(--color-ink-500)]"
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <TickerLogo symbol={tr.symbol} size={24} />
                          <span className="min-w-0">
                            <span className="block truncate text-[13.5px] font-semibold tracking-[-0.01em] text-ink-50">{tr.symbol}</span>
                            <span className={['mt-0.5 block text-[10.5px] font-semibold uppercase', tr.side === 'long' ? 'text-up' : 'text-down'].join(' ')}>
                              {tr.side === 'long' ? t('trades.filter.long') : t('trades.filter.short')}
                            </span>
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-2.5">
                          <span className={['font-mono text-[13.5px] font-semibold tabular-nums', p > 0 ? 'text-up' : p < 0 ? 'text-down' : 'text-ink-50'].join(' ')}>
                            {signed(p)}
                          </span>
                          <ArrowUpRight size={14} className="text-ink-300 transition-colors group-hover:text-ink-50" />
                        </span>
                      </Link>
                    )
                  })}
                </div>
              </Card>
            </div>
          )}

          <Card className="p-4" noHover>
            <div className="rounded-lg border border-[rgb(var(--overlay)/0.10)] bg-[rgb(var(--overlay)/0.025)] px-4 py-5 text-center">
              <div className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-ink-200">{t('cal.net')}</div>
              <div
                className={[
                  'mt-2 truncate font-mono text-[30px] font-semibold leading-none tracking-[-0.05em] sm:text-[34px]',
                  summary.net > 0 ? 'text-up' : summary.net < 0 ? 'text-down' : 'text-ink-50',
                ].join(' ')}
              >
                {valFull(summary.net, summary.netPct)}
              </div>
              <div className="mt-2 font-mono text-[11px] font-medium text-ink-200">
                {display === 'money' ? pctStr(summary.netPct) : signed(summary.net)}
              </div>
            </div>

            {summary.daysTraded > 0 ? (
              <>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Stat label={t('cal.winDays')} value={String(summary.winDays)} tone="up" />
                  <Stat label={t('cal.loseDays')} value={String(summary.loseDays)} tone="down" />
                  <Stat label={t('cal.trades')} value={String(summary.tradesCount)} />
                  <Stat label={t('cal.winRate')} value={`${Math.round(summary.winRate)}%`} />
                </div>

                <div className="mt-3 space-y-2 border-t border-[rgb(var(--overlay)/0.08)] pt-3">
                  {summary.best && summary.best.pnl > 0 && (
                    <DayLine label={t('cal.bestDay')} dayKey={summary.best.key} pnl={summary.best.pnl} locale={locale} signed={signed} />
                  )}
                  {summary.worst && summary.worst.pnl < 0 && (
                    <DayLine label={t('cal.worstDay')} dayKey={summary.worst.key} pnl={summary.worst.pnl} locale={locale} signed={signed} />
                  )}
                </div>
              </>
            ) : (
              <div className="mt-4 text-center text-[12px] text-ink-100">{t('cal.emptyMonth')}</div>
            )}

            {!selected && (
              <>
                <div className="my-4 h-px bg-[rgb(var(--overlay)/0.06)]" />
                <div className="flex items-center justify-center gap-2 text-center text-[12px] leading-relaxed text-ink-100">
                  <CalendarDays size={14} className="shrink-0 text-ink-200" />
                  {t('cal.selectDay')}
                </div>
              </>
            )}
          </Card>

          <Card className="p-4" noHover>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Clock3 size={14} className="text-ink-200" />
                <h2 className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-ink-100">
                  {t('cal.activity')}
                </h2>
              </div>
              <Link
                to="/app/trades"
                className="flex items-center gap-1 text-[10.5px] font-medium text-ink-200 transition-colors hover:text-ink-50"
              >
                {t('cal.viewAll')}
                <ArrowUpRight size={12} />
              </Link>
            </div>

            <section className="mt-4" aria-labelledby="calendar-open-positions">
              <div className="flex items-center justify-between gap-2">
                <h3 id="calendar-open-positions" className="text-[12px] font-semibold text-ink-50">
                  {t('cal.openPositions')}
                </h3>
                <div className="flex items-center gap-2 text-[10px] font-medium text-ink-200">
                  <span className="rounded-md border border-[rgb(var(--overlay)/0.09)] px-1.5 py-0.5 font-mono text-ink-100">
                    {activity.openTotal}
                  </span>
                  {activity.openTotal > 0 && (
                    <span className="font-mono">{activity.openRiskPct.toFixed(2)}% {t('cal.risk')}</span>
                  )}
                </div>
              </div>
              <div className="mt-2 space-y-1">
                {activity.openPositions.length > 0 ? activity.openPositions.map((tr) => (
                  <Link
                    key={tr.id}
                    to={`/app/trades/${tr.id}`}
                    className="group flex items-center justify-between gap-3 rounded-md border border-transparent bg-[rgb(var(--overlay)/0.025)] px-2.5 py-2.5 transition-colors hover:border-[rgb(var(--overlay)/0.09)] hover:bg-[rgb(var(--overlay)/0.045)]"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <TickerLogo symbol={tr.symbol} size={24} />
                      <span className="min-w-0">
                        <span className="block truncate text-[13px] font-semibold tracking-[-0.01em] text-ink-50">{tr.symbol}</span>
                        <span className="mt-0.5 flex items-center gap-1.5 text-[11px] font-medium text-ink-100">
                          <span className={tr.side === 'long' ? 'text-up' : 'text-down'}>
                            {tr.side === 'long' ? t('trades.filter.long') : t('trades.filter.short')}
                          </span>
                          <span>·</span>
                          <span>{tradeDate(tr)}</span>
                        </span>
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-[13px] font-bold tabular-nums text-ink-50">
                        {tr.riskPct != null ? `${tr.riskPct.toFixed(2)}%` : '—'}
                      </span>
                      <span className="block text-[10px] font-medium text-ink-200">{t('cal.risk')}</span>
                    </span>
                  </Link>
                )) : (
                  <div className="rounded-md border border-dashed border-[rgb(var(--overlay)/0.08)] px-3 py-3 text-center text-[11px] text-ink-200">
                    {t('cal.noOpenPositions')}
                  </div>
                )}
              </div>
            </section>

            <section className="mt-4 border-t border-[rgb(var(--overlay)/0.06)] pt-4" aria-labelledby="calendar-recent-trades">
              <h3 id="calendar-recent-trades" className="text-[12px] font-semibold text-ink-50">
                {t('cal.recentTrades')}
              </h3>
              <div className="mt-2 space-y-1">
                {activity.recentTrades.length > 0 ? activity.recentTrades.map((tr) => {
                  const p = pnlFor(tr, capFor(tr)) ?? 0
                  return (
                    <Link
                      key={tr.id}
                      to={`/app/trades/${tr.id}`}
                      className="group flex items-center justify-between gap-3 rounded-md border border-transparent px-2.5 py-2 transition-colors hover:border-[rgb(var(--overlay)/0.08)] hover:bg-[rgb(var(--overlay)/0.035)]"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <TickerLogo symbol={tr.symbol} size={22} />
                        <span className="min-w-0">
                          <span className="block truncate text-[13px] font-semibold tracking-[-0.01em] text-ink-50">{tr.symbol}</span>
                          <span className="mt-0.5 block text-[11px] font-medium text-ink-100">{tradeDate(tr)}</span>
                        </span>
                      </span>
                      <span className={['shrink-0 text-[13px] font-bold tabular-nums', p > 0 ? 'text-up' : p < 0 ? 'text-down' : 'text-ink-50'].join(' ')}>
                        {signed(p)}
                      </span>
                    </Link>
                  )
                }) : (
                  <div className="rounded-md border border-dashed border-[rgb(var(--overlay)/0.08)] px-3 py-3 text-center text-[11px] text-ink-200">
                    {t('cal.noRecentTrades')}
                  </div>
                )}
              </div>
            </section>
          </Card>
        </div>
      </div>
      )}

      {range !== 'month' && (
        <div
          onMouseLeave={() => setHovered(null)}
          className="lg:flex min-h-0 lg:flex-1 lg:flex-col"
        >
          <Card className="mb-3 p-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <div className="text-[10px] uppercase tracking-[0.18em] text-ink-100">
                  {t('cal.net')} · {view.year}
                </div>
                <div
                  className={[
                    'mt-1 font-mono text-[26px] leading-none tracking-tight',
                    yearData.net > 0 ? 'text-up' : yearData.net < 0 ? 'text-down' : 'text-ink-50',
                  ].join(' ')}
                >
                  {valFull(yearData.net, yearData.pct)}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Stat label={t('cal.winDays')} value={String(yearData.winDays)} tone="up" />
                <Stat label={t('cal.loseDays')} value={String(yearData.loseDays)} tone="down" />
                <Stat label={t('cal.trades')} value={String(yearData.trades)} />
                <Stat label={t('cal.winRate')} value={`${Math.round(yearData.winRate)}%`} />
              </div>
            </div>
          </Card>

          {range === 'quarter' ? (
            <div className="grid grid-cols-1 gap-3 lg:min-h-0 lg:flex-1 lg:grid-cols-2">
              {[0, 1, 2, 3].map((q) => {
                const qNet = yearData.months.slice(q * 3, q * 3 + 3).reduce((s, m) => s + m.net, 0)
                const qPct = yearData.months.slice(q * 3, q * 3 + 3).reduce((s, m) => s + m.pct, 0)
                const hovAgg = hovered ? byDay.get(hovered) : undefined
                const hovInQ =
                  !!hovAgg &&
                  (() => {
                    const d = new Date(hovered! + 'T00:00:00')
                    return d.getFullYear() === view.year && Math.floor(d.getMonth() / 3) === q
                  })()
                return (
                  <Card key={q} className="flex flex-col p-5">
                    <div className="mb-5 flex h-6 items-center justify-between">
                      <span className="text-[12px] font-semibold uppercase tracking-[0.14em] text-ink-100">
                        Q{q + 1}
                      </span>
                      <AnimatePresence mode="wait" initial={false}>
                        {hovInQ && hovAgg ? (
                          <motion.span
                            key={`d-${hovered}`}
                            initial={{ opacity: 0, y: -4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 4 }}
                            transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                            className="inline-flex items-center gap-2 rounded-md border border-[rgb(var(--overlay)/0.10)] bg-[rgb(var(--overlay)/0.04)] px-2 py-0.5 font-mono text-[11px]"
                          >
                            <span className="text-ink-100">{dayShort(hovered!)}</span>
                            <span className={hovAgg.pnl > 0 ? 'text-up' : hovAgg.pnl < 0 ? 'text-down' : 'text-ink-100'}>
                              {valFull(hovAgg.pnl, hovAgg.pct)}
                            </span>
                            <span className="text-ink-100">{hovAgg.trades}×</span>
                          </motion.span>
                        ) : qNet !== 0 ? (
                          <motion.span
                            key="net"
                            initial={{ opacity: 0, y: -4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 4 }}
                            transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                            className={['font-mono text-[12px]', qNet > 0 ? 'text-up' : 'text-down'].join(' ')}
                          >
                            {valCompact(qNet, qPct)}
                          </motion.span>
                        ) : null}
                      </AnimatePresence>
                    </div>
                    <div className="grid flex-1 grid-cols-3 gap-4">
                      {[0, 1, 2].map((mi) => {
                        const mo = q * 3 + mi
                        return (
                          <MiniMonth
                            key={mi}
                            year={view.year}
                            month={mo}
                            byDay={byDay}
                            hovered={hovered}
                            mNet={yearData.months[mo].net}
                            mPct={yearData.months[mo].pct}
                            todayKey={todayKey}
                            locale={locale}
                            onHover={setHovered}
                            onPick={drillToDay}
                            miniBg={miniBg}
                            valCompact={valCompact}
                            dayShort={dayShort}
                          />
                        )
                      })}
                    </div>
                  </Card>
                )
              })}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {Array.from({ length: 12 }).map((_, m) => (
                <Card key={m} className="p-4">
                  <MiniMonth
                    year={view.year}
                    month={m}
                    readout
                    byDay={byDay}
                    hovered={hovered}
                    mNet={yearData.months[m].net}
                    mPct={yearData.months[m].pct}
                    todayKey={todayKey}
                    locale={locale}
                    onHover={setHovered}
                    onPick={drillToDay}
                    miniBg={miniBg}
                    valCompact={valCompact}
                    dayShort={dayShort}
                  />
                </Card>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}


function MiniMonth({
  year,
  month,
  readout = false,
  byDay,
  hovered,
  mNet,
  mPct,
  todayKey,
  locale,
  onHover,
  onPick,
  miniBg,
  valCompact,
  dayShort,
}: {
  year: number
  month: number
  readout?: boolean
  byDay: Map<string, DayAgg>
  hovered: string | null
  mNet: number
  mPct: number
  todayKey: string
  locale: string
  onHover: (key: string) => void
  onPick: (year: number, month: number, key: string) => void
  miniBg: (agg: DayAgg) => string
  valCompact: (pnl: number, pct: number) => string
  dayShort: (key: string) => string
}) {
  const first = new Date(year, month, 1)
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const startDow = (first.getDay() + 6) % 7
  const days: ({ day: number; key: string; agg: DayAgg | undefined } | null)[] = []
  for (let i = 0; i < startDow; i++) days.push(null)
  for (let d = 1; d <= daysInMonth; d++) {
    const key = localKey(new Date(year, month, d))
    days.push({ day: d, key, agg: byDay.get(key) })
  }
  const name = new Date(year, month, 1).toLocaleDateString(locale, { month: 'short' })
  const hovAgg = readout && hovered ? byDay.get(hovered) : undefined
  const hovHere =
    !!hovAgg &&
    (() => {
      const d = new Date(hovered! + 'T00:00:00')
      return d.getFullYear() === year && d.getMonth() === month
    })()
  return (
    <div className="min-w-0">
      <div className="mb-2 flex h-5 items-center justify-between gap-2">
        <span className="text-[12px] font-medium capitalize text-ink-100">{name}</span>
        {readout ? (
          <AnimatePresence mode="wait" initial={false}>
            {hovHere && hovAgg ? (
              <motion.span
                key={`d-${hovered}`}
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                className="inline-flex shrink-0 items-center gap-1.5 font-mono text-[10.5px]"
              >
                <span className="text-ink-100">{dayShort(hovered!)}</span>
                <span className={hovAgg.pnl > 0 ? 'text-up' : hovAgg.pnl < 0 ? 'text-down' : 'text-ink-100'}>
                  {valCompact(hovAgg.pnl, hovAgg.pct)}
                </span>
                <span className="text-ink-100">{hovAgg.trades}×</span>
              </motion.span>
            ) : mNet !== 0 ? (
              <motion.span
                key="net"
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                className={['shrink-0 font-mono text-[10.5px]', mNet > 0 ? 'text-up' : 'text-down'].join(' ')}
              >
                {valCompact(mNet, mPct)}
              </motion.span>
            ) : null}
          </AnimatePresence>
        ) : (
          mNet !== 0 && (
            <span className={['shrink-0 font-mono text-[10.5px]', mNet > 0 ? 'text-up' : 'text-down'].join(' ')}>
              {valCompact(mNet, mPct)}
            </span>
          )
        )}
      </div>
      <div className="grid grid-cols-7 gap-[3px]">
        {days.map((c, i) =>
          c ? (
            <button
              key={i}
              type="button"
              disabled={!c.agg}
              data-calendar-cell="heatmap"
              aria-label={c.agg ? `${dayShort(c.key)} · ${valCompact(c.agg.pnl, c.agg.pct)} · ${c.agg.trades}` : undefined}
              onMouseEnter={() => c.agg && onHover(c.key)}
              onClick={() => c.agg && onPick(year, month, c.key)}
              style={{ background: c.agg ? miniBg(c.agg) : 'rgb(var(--overlay)/0.05)' }}
              className={[
                'aspect-square rounded-[3px] transition-transform',
                c.agg
                  ? 'cursor-pointer hover:scale-[1.4] hover:ring-1 hover:ring-[rgb(var(--overlay)/0.45)]'
                  : 'cursor-default',
                c.key === todayKey ? 'ring-1 ring-accent' : '',
              ].join(' ')}
            />
          ) : (
            <div key={i} className="aspect-square" />
          ),
        )}
      </div>
    </div>
  )
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: 'up' | 'down' }) {
  return (
    <div className="rounded-lg border border-[rgb(var(--overlay)/0.08)] bg-[rgb(var(--overlay)/0.03)] px-3 py-3">
      <div
        className={[
          'text-[20px] font-bold leading-none tracking-[-0.015em] tabular-nums',
          tone === 'up' ? 'text-up' : tone === 'down' ? 'text-down' : 'text-ink-50',
        ].join(' ')}
      >
        {value}
      </div>
      <div className="mt-2 text-[11px] font-medium leading-tight text-ink-100">{label}</div>
    </div>
  )
}

function DayLine({
  label,
  dayKey,
  pnl,
  locale,
  signed,
}: {
  label: string
  dayKey: string
  pnl: number
  locale: string
  signed: (n: number) => string
}) {
  const d = new Date(dayKey + 'T00:00:00').toLocaleDateString(locale, { day: 'numeric', month: 'short' })
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-[13px] font-medium text-ink-50">{label}</span>
      <span className="flex items-baseline gap-2.5">
        <span className="text-[12px] font-medium text-ink-100">{d}</span>
        <span className={['text-[13px] font-bold tabular-nums', pnl > 0 ? 'text-up' : 'text-down'].join(' ')}>{signed(pnl)}</span>
      </span>
    </div>
  )
}
