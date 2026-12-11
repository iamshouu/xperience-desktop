import { useMemo, useState } from 'react'
import { motion } from 'motion/react'
import type { TradeSession } from '../lib/trades'
import type { SessionStat } from '../hooks/useDashboardData'
import { useT } from '../hooks/useT'
import WidgetEmpty from './WidgetEmpty'
import { fmtR } from './backtests/terminal'

const MAIN_SESSIONS: TradeSession[] = ['asia', 'frankfurt', 'london', 'ny']
const POSITIVE = 'var(--color-up)'
const NEGATIVE = 'var(--color-down)'
const NEUTRAL = 'var(--color-accent-dim)'
const BAR_POSITIVE = 'var(--color-up)'
const BAR_NEGATIVE = 'var(--color-down)'

interface Props {
  sessions: Record<TradeSession, SessionStat>
  includeOffHours?: boolean
}

interface SessionRow {
  key: TradeSession
  label: string
  count: number
  winRate: number
  sum: number
}

export default function SessionBreakdown({
  sessions,
  includeOffHours = true,
}: Props) {
  const { t } = useT()
  const visibleIds = useMemo<TradeSession[]>(() => {
    const ids = [...MAIN_SESSIONS]
    if (includeOffHours && (sessions.off?.count ?? 0) > 0) ids.push('off')
    return ids
  }, [includeOffHours, sessions])

  const rows = useMemo<SessionRow[]>(
    () =>
      visibleIds
        .map((id) => sessions[id])
        .filter((stat) => stat.count > 0)
        .map((stat) => ({
          key: stat.id,
          label: t(`session.${stat.id}`),
          count: stat.count,
          winRate: Math.round(stat.winRate),
          sum: stat.sumR,
        }))
        .sort((a, b) => b.sum - a.sum || b.count - a.count),
    [sessions, t, visibleIds],
  )

  const total = rows.reduce((sum, row) => sum + row.count, 0)
  const leader = rows[0]

  if (total === 0 || !leader) {
    return <WidgetEmpty title={t('wsess.title')} hint={t('wsess.empty')} />
  }

  const chartHeight = Math.max(142, rows.length * 40)

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="liquid-glass flex h-full min-h-0 flex-col overflow-hidden rounded-2xl p-5"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <span className="block text-[13px] font-semibold tracking-[-0.01em] text-ink-50">
            {t('wsess.title')}
          </span>
          <span className="mt-1 block text-[11px] font-medium text-ink-50">
            {t('bt.report.session.meta')}
          </span>
        </div>
        <span className="shrink-0 font-mono text-[10.5px] font-medium tabular-nums text-ink-50">
          {total} {total === 1 ? t('wsess.trade') : t('wsess.trades')}
        </span>
      </div>

      <div className="mt-5 flex items-end justify-between gap-4">
        <div className="min-w-0">
          <span
            className="block font-mono text-[36px] font-semibold leading-none tracking-[-0.03em] tabular-nums"
            style={{ color: resultColor(leader.sum) }}
          >
            {fmtR(leader.sum)}
          </span>
          <span className="mt-2 block truncate text-[12.5px] font-semibold text-ink-50">
            {leader.label}
          </span>
        </div>

        <div className="shrink-0 pb-0.5 text-right">
          <span className="block font-mono text-[12px] font-semibold tabular-nums text-ink-50">
            {leader.count}{' '}
            {leader.count === 1 ? t('wsess.trade') : t('wsess.trades')}
          </span>
          <span className="mt-1 block font-mono text-[12px] font-semibold tabular-nums text-accent">
            {leader.winRate}%
          </span>
        </div>
      </div>

      <div className="mt-5 min-h-0 flex-1 border-t border-ink-500 pt-4">
        <div
          className="grid min-h-0 grid-cols-[112px_minmax(0,1fr)_58px] gap-3"
          style={{ height: chartHeight }}
        >
          <div className="flex min-w-0 flex-col">
            {rows.map((row) => (
              <div
                key={row.key}
                className="flex min-h-0 flex-1 flex-col justify-center"
              >
                <span className="truncate text-[12px] font-semibold leading-tight text-ink-50">
                  {row.label}
                </span>
                <span className="mt-1 whitespace-nowrap font-mono text-[10.5px] font-semibold leading-none tabular-nums text-ink-50">
                  {row.count}{' '}
                  {row.count === 1 ? t('wsess.trade') : t('wsess.trades')}
                  <span className="px-1 text-ink-100">/</span>
                  <span className="text-accent">{row.winRate}%</span>
                </span>
              </div>
            ))}
          </div>

          <SessionRankingChart
            rows={rows}
            tradeSingular={t('wsess.trade')}
            tradePlural={t('wsess.trades')}
            winRateLabel={t('dash.winRateLower')}
          />

          <div className="flex flex-col text-right">
            {rows.map((row) => (
              <div
                key={row.key}
                className="flex min-h-0 flex-1 items-center justify-end"
              >
                <span
                  className="font-mono text-[12px] font-semibold tabular-nums"
                  style={{ color: resultColor(row.sum) }}
                >
                  {fmtR(row.sum)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </motion.div>
  )
}

function SessionRankingChart({
  rows,
  tradeSingular,
  tradePlural,
  winRateLabel,
}: {
  rows: SessionRow[]
  tradeSingular: string
  tradePlural: string
  winRateLabel: string
}) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null)
  const axis = useMemo(() => {
    const values = rows.map((row) => row.sum)
    let min = Math.min(0, ...values)
    let max = Math.max(0, ...values)

    if (min === max) {
      min = -1
      max = 1
    } else {
      const padding = Math.max((max - min) * 0.06, 0.15)
      if (min < 0) min -= padding
      if (max > 0) max += padding
    }

    const range = max - min
    const position = (value: number) => ((value - min) / range) * 100
    return { position, zero: position(0) }
  }, [rows])

  return (
    <div className="relative h-full min-h-0 w-full" aria-label={winRateLabel}>
      <span
        aria-hidden
        className="pointer-events-none absolute inset-y-[7px] z-[1] w-px bg-[rgb(var(--overlay)/0.42)]"
        style={{ left: `${axis.zero}%` }}
      />
      <div className="relative flex h-full flex-col">
        {rows.map((row, index) => {
          const valuePosition = axis.position(row.sum)
          const left = row.sum >= 0 ? axis.zero : valuePosition
          const width = Math.abs(valuePosition - axis.zero)
          const color = barColor(row.sum)
          const isHovered = hoveredIndex === index
          const isDimmed = hoveredIndex !== null && !isHovered
          const trades = row.count === 1 ? tradeSingular : tradePlural

          return (
            <div
              key={row.key}
              title={`${row.label}: ${fmtR(row.sum)} · ${row.count} ${trades} · ${winRateLabel}: ${row.winRate}%`}
              onPointerEnter={() => setHoveredIndex(index)}
              onPointerLeave={() => setHoveredIndex(null)}
              className="relative flex min-h-0 flex-1 items-center"
            >
              <span aria-hidden className="absolute inset-x-0 h-4 rounded bg-[rgb(var(--overlay)/0.10)]" />
              <span
                aria-hidden
                className={[
                  'absolute h-4 transition-[left,width,opacity] duration-300 ease-out',
                  row.sum >= 0 ? 'rounded-r' : 'rounded-l',
                ].join(' ')}
                style={{
                  left: `${left}%`,
                  width: `${width}%`,
                  backgroundColor: color,
                  opacity: isDimmed ? 0.3 : 1,
                  boxShadow: 'none',
                }}
              />
            </div>
          )
        })}
      </div>
    </div>
  )
}

function resultColor(value: number): string {
  if (value > 0) return POSITIVE
  if (value < 0) return NEGATIVE
  return NEUTRAL
}

function barColor(value: number): string {
  if (value > 0) return BAR_POSITIVE
  if (value < 0) return BAR_NEGATIVE
  return NEUTRAL
}
