import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'motion/react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Check, Plus, SlidersHorizontal } from 'lucide-react'
import type { Currency } from '../lib/profile'
import { formatMoney } from '../lib/profile'
import { useT } from '../hooks/useT'
import WidgetEmpty from './WidgetEmpty'
import { isReadonlyDemo } from '../lib/demoSession'

export type ChartMode = 'pnl' | 'balance'

export interface BalancePoint {
  day: number
  balance: number
  pct: number
  date: string
}

interface ChartPoint extends BalancePoint {
  pnl: number
}

export interface AccountBalanceSummary {
  winRate: number
  profitFactor: number | null
  tradeCount: number
  averageTrade: number
  pnl: number
}

interface Props {
  data?: BalancePoint[]
  title?: string
  currency?: Currency
  currentBalance?: number
  summary?: AccountBalanceSummary
  // Landing preview supplies its own theme. The dashboard inherits the active
  // workspace palette, so the value is intentionally not needed here.
  themeOverride?: 'dark' | 'light'
  chartInitialDimension?: { width: number; height: number }
}

const MODES: { id: ChartMode; label: string }[] = [
  { id: 'pnl', label: 'P&L' },
  { id: 'balance', label: 'wacctbal.modeBalance' },
]

type SummaryCriterion = 'winRate' | 'profitFactor' | 'averageTrade' | 'tradeCount'

const SUMMARY_CRITERIA_KEY = 'x-perience.account-balance-summary-criteria'
const DEFAULT_SUMMARY_CRITERIA: SummaryCriterion[] = ['winRate', 'profitFactor', 'averageTrade']
const ALL_SUMMARY_CRITERIA: SummaryCriterion[] = ['winRate', 'profitFactor', 'averageTrade', 'tradeCount']

function readSummaryCriteria(): SummaryCriterion[] {
  try {
    const raw = window.localStorage.getItem(SUMMARY_CRITERIA_KEY)
    if (!raw) return DEFAULT_SUMMARY_CRITERIA
    const values = JSON.parse(raw)
    if (!Array.isArray(values)) return DEFAULT_SUMMARY_CRITERIA
    return ALL_SUMMARY_CRITERIA.filter((criterion) => values.includes(criterion))
  } catch {
    return DEFAULT_SUMMARY_CRITERIA
  }
}

function localeFor(lang: string) {
  return lang === 'ru' ? 'ru-RU' : lang === 'uk' ? 'uk-UA' : 'en-US'
}

function signedMoney(amount: number, currency: Currency, compact = false) {
  const sign = amount > 0 ? '+' : amount < 0 ? '−' : ''
  return `${sign}${formatMoney(Math.abs(amount), currency, compact ? { compact: true } : undefined)}`
}

function axisMoney(value: number, currency: Currency) {
  const symbol = currency === 'EUR' ? '€' : currency === 'RUB' ? '₽' : '$'
  const prefix = value < 0 ? '−' : ''
  const abs = Math.abs(value)
  if (abs >= 1_000_000) return `${prefix}${symbol}${(abs / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 1)}M`
  if (abs >= 1_000) return `${prefix}${symbol}${(abs / 1_000).toFixed(abs >= 10_000 ? 0 : 1)}K`
  return `${prefix}${symbol}${Math.round(abs)}`
}

function numberDomain(values: number[], includeZero: boolean): [number, number] {
  const safeValues = values.length ? values : [0]
  const minimum = Math.min(...safeValues, includeZero ? 0 : Infinity)
  const maximum = Math.max(...safeValues, includeZero ? 0 : -Infinity)
  const range = Math.max(1, maximum - minimum)
  const padding = range * 0.16
  return [Math.floor(minimum - padding), Math.ceil(maximum + padding)]
}

function chartTicks([minimum, maximum]: [number, number]) {
  const step = (maximum - minimum) / 3
  return [...new Set([0, 1, 2, 3].map((index) => Math.round(minimum + step * index)))]
}

export default function AccountBalanceChart({
  data = [],
  title = 'wacctbal.title',
  currency = 'USD',
  currentBalance,
  summary,
  themeOverride: _themeOverride,
  chartInitialDimension,
}: Props) {
  const { t, lang } = useT()
  const [mode, setMode] = useState<ChartMode>('pnl')
  const [summaryCriteria, setSummaryCriteria] = useState<SummaryCriterion[]>(readSummaryCriteria)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const settingsRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const closeOnOutsidePress = (event: PointerEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(event.target as Node)) setSettingsOpen(false)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSettingsOpen(false)
    }
    if (settingsOpen) {
      document.addEventListener('pointerdown', closeOnOutsidePress)
      document.addEventListener('keydown', closeOnEscape)
    }
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePress)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [settingsOpen])

  const chartData = useMemo<ChartPoint[]>(() => {
    const openingBalance = data[0]?.balance ?? currentBalance ?? 0
    return data.map((point) => ({ ...point, pnl: point.balance - openingBalance }))
  }, [currentBalance, data])

  const stats = useMemo(() => {
    const openingBalance = chartData[0]?.balance ?? currentBalance ?? 0
    const balance = currentBalance ?? chartData[chartData.length - 1]?.balance ?? openingBalance
    const pnl = balance - openingBalance
    const pnlPct = openingBalance > 0 ? (pnl / openingBalance) * 100 : 0
    return { openingBalance, balance, pnl, pnlPct }
  }, [chartData, currentBalance])

  const dataKey = mode === 'pnl' ? 'pnl' : 'balance'
  const yDomain = useMemo(
    () => numberDomain(chartData.map((point) => point[dataKey]), mode === 'pnl'),
    [chartData, dataKey, mode],
  )
  const yTicks = useMemo(() => chartTicks(yDomain), [yDomain])
  const periodPnl = summary?.pnl ?? stats.pnl
  const profitFactor = summary?.profitFactor ?? null
  const trendClass = stats.pnlPct > 0.004 ? 'text-up' : stats.pnlPct < -0.004 ? 'text-down' : 'text-ink-100'
  const chartStroke = mode === 'balance'
    ? 'var(--color-accent-bright)'
    : periodPnl > 0 ? 'var(--color-up)' : periodPnl < 0 ? 'var(--color-down)' : 'var(--color-ink-300)'
  const startLineValue = mode === 'pnl' ? 0 : stats.openingBalance

  const summaryMetrics: { id: SummaryCriterion; label: string; value: string; tone?: 'up' | 'down' | 'neutral' }[] = [
    { id: 'winRate', label: t('wrad.winRate'), value: `${summary?.winRate.toFixed(0) ?? '0'}%` },
    {
      id: 'profitFactor',
      label: t('wrad.profitFactor'),
      value: profitFactor === Infinity ? '∞' : profitFactor == null ? '—' : profitFactor.toFixed(2),
      tone: profitFactor != null && profitFactor < 1 ? 'down' : profitFactor != null ? 'up' : 'neutral',
    },
    {
      id: 'averageTrade',
      label: t('wres.metric.avgTrade'),
      value: signedMoney(summary?.averageTrade ?? 0, currency, true),
      tone: (summary?.averageTrade ?? 0) > 0 ? 'up' : (summary?.averageTrade ?? 0) < 0 ? 'down' : 'neutral',
    },
    { id: 'tradeCount', label: t('wacctbal.metricTrades'), value: String(summary?.tradeCount ?? 0) },
  ]
  const visibleSummaryMetrics = summaryMetrics.filter((metric) => summaryCriteria.includes(metric.id))
  const summaryGridClass = visibleSummaryMetrics.length === 1
    ? 'grid-cols-1'
    : visibleSummaryMetrics.length === 2
      ? 'grid-cols-2'
      : visibleSummaryMetrics.length === 3
        ? 'grid-cols-2 sm:grid-cols-3'
        : visibleSummaryMetrics.length === 4
          ? 'grid-cols-2 sm:grid-cols-4'
          : 'grid-cols-2 sm:grid-cols-5'
  const criteriaLabels: Record<SummaryCriterion, string> = {
    winRate: t('wrad.winRate'),
    profitFactor: t('wrad.profitFactor'),
    averageTrade: t('wres.metric.avgTrade'),
    tradeCount: t('wacctbal.metricTrades'),
  }

  const toggleCriterion = (criterion: SummaryCriterion) => {
    setSummaryCriteria((current) => {
      const next = current.includes(criterion)
        ? current.filter((item) => item !== criterion)
        : ALL_SUMMARY_CRITERIA.filter((item) => current.includes(item) || item === criterion)
      try {
        if (!isReadonlyDemo()) window.localStorage.setItem(SUMMARY_CRITERIA_KEY, JSON.stringify(next))
      } catch {
        // Persistence is a convenience; the current session still reflects the choice.
      }
      return next
    })
  }

  if (data.length === 0) {
    return <WidgetEmpty title={t(title)} hint={t('wacctbal.empty')} />
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
      className="liquid-glass flex h-full min-h-0 flex-col overflow-hidden rounded-2xl"
    >
      <div className="flex min-h-0 flex-1 flex-col px-5 pb-3 pt-4 sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <div className="xp-segmented flex items-center gap-0.5 rounded-lg border border-[rgb(var(--overlay)/0.1)] bg-[rgb(var(--overlay)/0.04)] p-0.5">
            {MODES.map((item) => {
              const active = mode === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setMode(item.id)}
                  className={[
                    'rounded-md px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-[0.07em] transition-colors',
                    active ? 'bg-accent text-ink-950' : 'text-ink-100 hover:text-ink-50',
                  ].join(' ')}
                >
                  {item.label === 'P&L' ? item.label : t(item.label)}
                </button>
              )
            })}
          </div>
          <div ref={settingsRef} className="relative">
            <button
              type="button"
              onClick={() => setSettingsOpen((open) => !open)}
              aria-expanded={settingsOpen}
              aria-controls="account-balance-summary-settings"
              aria-label={t('wacctbal.summarySettings')}
              title={t('wacctbal.summarySettings')}
              className={[
                'flex h-7 w-7 items-center justify-center rounded-md border transition-colors',
                settingsOpen
                  ? 'border-accent/35 bg-accent-soft text-accent'
                  : 'border-transparent text-ink-300 hover:border-[rgb(var(--overlay)/0.1)] hover:bg-[rgb(var(--overlay)/0.04)] hover:text-ink-100',
              ].join(' ')}
            >
              <SlidersHorizontal size={14} strokeWidth={1.8} aria-hidden />
            </button>

            {settingsOpen && (
              <motion.div
                id="account-balance-summary-settings"
                initial={{ opacity: 0, y: -4, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className="absolute right-0 top-[calc(100%+8px)] z-30 w-[220px] origin-top-right rounded-xl border border-[rgb(var(--overlay)/0.12)] bg-[var(--color-popover)] p-2 shadow-[0_22px_56px_-24px_rgba(0,0,0,0.7)]"
              >
                <div className="px-2 py-1.5">
                  <div className="text-[11px] font-semibold text-ink-50">{t('wacctbal.summarySettings')}</div>
                  <p className="mt-0.5 text-[10px] leading-[1.35] text-ink-200">{t('wacctbal.summarySettingsHint')}</p>
                </div>
                <div className="mt-1 border-t border-[rgb(var(--overlay)/0.075)] pt-1">
                  {ALL_SUMMARY_CRITERIA.map((criterion) => {
                    const selected = summaryCriteria.includes(criterion)
                    return (
                      <button
                        key={criterion}
                        type="button"
                        role="checkbox"
                        aria-checked={selected}
                        onClick={() => toggleCriterion(criterion)}
                        className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-2 text-left text-[11px] transition-colors hover:bg-[rgb(var(--overlay)/0.045)]"
                      >
                        <span className={selected ? 'font-medium text-ink-50' : 'text-ink-100'}>{criteriaLabels[criterion]}</span>
                        <span className={[
                          'flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border transition-colors',
                          selected ? 'border-accent bg-accent text-ink-950' : 'border-[rgb(var(--overlay)/0.16)] text-ink-200',
                        ].join(' ')}>
                          {selected ? <Check size={10} strokeWidth={3} /> : <Plus size={10} strokeWidth={2.4} />}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </motion.div>
            )}
          </div>
        </div>

        <motion.div
          key={mode}
          initial={{ opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="mt-3 flex min-h-[32px] items-baseline gap-2.5"
        >
          <div className={[
            'font-mono text-[25px] font-medium leading-none tracking-[-0.04em] tabular-nums sm:text-[28px]',
            mode === 'pnl' && periodPnl !== 0 ? (periodPnl > 0 ? 'text-up' : 'text-down') : 'text-ink-50',
          ].join(' ')}>
            {mode === 'pnl' ? signedMoney(periodPnl, currency) : formatMoney(stats.balance, currency)}
          </div>
          <span className={['font-mono text-[11px] font-medium tabular-nums', trendClass].join(' ')}>
            {stats.pnlPct > 0 ? '+' : stats.pnlPct < 0 ? '−' : ''}{Math.abs(stats.pnlPct).toFixed(2)}%
          </span>
        </motion.div>

        <motion.div
          key={`${mode}-chart`}
          initial={{ opacity: 0, clipPath: 'inset(0 100% 0 0)' }}
          animate={{ opacity: 1, clipPath: 'inset(0 0 0 0)' }}
          transition={{ duration: 0.66, ease: [0.22, 1, 0.36, 1] }}
          className="mt-3 min-h-[154px] flex-1"
        >
          <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={chartInitialDimension}>
            <LineChart data={chartData} margin={{ top: 8, right: 10, bottom: 0, left: 2 }}>
              <CartesianGrid vertical={false} stroke="rgb(var(--overlay)/0.055)" strokeDasharray="2 5" />
              <XAxis
                dataKey="day"
                axisLine={false}
                tickLine={false}
                tick={{ fill: 'var(--color-ink-200)', fontSize: 10, fontFamily: 'var(--font-sans)', fontWeight: 500 }}
                tickMargin={10}
                interval="preserveStartEnd"
                minTickGap={46}
                tickFormatter={(value: number) => {
                  const point = chartData[value]
                  if (!point?.date) return ''
                  const date = new Date(point.date)
                  return Number.isNaN(date.getTime())
                    ? ''
                    : new Intl.DateTimeFormat(localeFor(lang), { day: 'numeric', month: 'short' }).format(date)
                }}
              />
              <YAxis
                orientation="right"
                axisLine={false}
                tickLine={false}
                tick={{ fill: 'var(--color-ink-200)', fontSize: 10, fontFamily: 'var(--font-sans)', fontWeight: 500 }}
                tickFormatter={(value: number) => axisMoney(value, currency)}
                domain={yDomain}
                ticks={yTicks}
                width={48}
              />
              <ReferenceLine
                y={startLineValue}
                stroke="var(--color-ink-200)"
                strokeOpacity={0.68}
                strokeWidth={1.15}
                strokeDasharray="4 4"
              />
              <Line
                type="monotone"
                dataKey={dataKey}
                stroke={chartStroke}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                dot={false}
                activeDot={<ChartActiveDot color={chartStroke} />}
                isAnimationActive={false}
              />
              <Tooltip
                cursor={{ stroke: 'rgb(var(--overlay)/0.32)', strokeDasharray: '3 4', strokeWidth: 1 }}
                content={<BalanceTooltip currency={currency} mode={mode} />}
                wrapperStyle={{ outline: 'none' }}
              />
            </LineChart>
          </ResponsiveContainer>
        </motion.div>
      </div>

      {visibleSummaryMetrics.length > 0 && (
        <div className="px-5 pb-4 sm:px-6">
          <div className={['grid gap-px overflow-hidden rounded-xl border border-[rgb(var(--overlay)/0.09)] bg-[rgb(var(--overlay)/0.075)]', summaryGridClass].join(' ')}>
            {visibleSummaryMetrics.map((metric) => (
              <SnapshotMetric key={metric.id} label={metric.label} value={metric.value} tone={metric.tone} />
            ))}
          </div>
        </div>
      )}
    </motion.div>
  )
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function ChartActiveDot({ cx, cy, color }: any) {
  if (cx == null || cy == null) return null
  return <circle cx={cx} cy={cy} r={4} fill={color} stroke="var(--color-popover)" strokeWidth={2.5} />
}

function SnapshotMetric({
  label,
  value,
  tone = 'neutral',
}: {
  label: string
  value: string
  tone?: 'up' | 'down' | 'neutral'
}) {
  const color = tone === 'up' ? 'text-up' : tone === 'down' ? 'text-down' : 'text-ink-50'
  return (
    <div className="min-w-0 bg-[rgb(var(--overlay)/0.025)] px-3.5 py-3">
      <div className="flex min-w-0 items-center gap-1.5 truncate text-[8.5px] font-medium uppercase tracking-[0.11em] text-ink-200">
        {label}
      </div>
      <div className={['mt-1 truncate font-mono text-[12px] font-medium leading-none tabular-nums', color].join(' ')}>{value}</div>
    </div>
  )
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function BalanceTooltip({ active, payload, currency, mode }: any) {
  const { t, lang } = useT()
  if (!active || !payload?.length) return null
  const point = payload[0].payload as ChartPoint
  const date = point.date ? new Date(point.date) : null
  const value = mode === 'pnl' ? point.pnl : point.balance
  const color = mode === 'balance' ? 'var(--color-accent-bright)' : value > 0 ? 'var(--color-up)' : value < 0 ? 'var(--color-down)' : 'var(--color-ink-50)'
  return (
    <div className="min-w-[142px] rounded-xl border border-[rgb(var(--overlay)/0.12)] bg-[var(--color-popover)] px-3 py-2.5 shadow-[0_18px_42px_-22px_rgba(0,0,0,0.72)]">
      <div className="text-[9px] font-medium uppercase tracking-[0.12em] text-ink-200">
        {date && !Number.isNaN(date.getTime()) ? new Intl.DateTimeFormat(localeFor(lang), { day: 'numeric', month: 'long' }).format(date) : `#${point.day + 1}`}
      </div>
      <div className="mt-1 font-mono text-[16px] font-medium leading-none tabular-nums" style={{ color }}>
        {mode === 'pnl' ? signedMoney(value, currency) : formatMoney(value, currency)}
      </div>
      <div className="mt-1.5 text-[10px] text-ink-100">
        {mode === 'pnl' ? t('wacctbal.modeBalance') : 'P&L'}{' '}
        <span className="font-mono tabular-nums text-ink-50">{mode === 'pnl' ? formatMoney(point.balance, currency) : signedMoney(point.pnl, currency)}</span>
      </div>
    </div>
  )
}
