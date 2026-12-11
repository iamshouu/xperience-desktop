import { motion } from 'motion/react'
import type { Currency } from '../lib/profile'
import { formatMoney } from '../lib/profile'
import { useT } from '../hooks/useT'
import WidgetEmpty from './WidgetEmpty'

interface Props {
  currency: Currency
  netPnl?: number
  netPnlPct?: number
  avgPnl?: number
  todayPnl?: number
  totalWon?: number
  totalLost?: number
  tradeCount?: number
  winRate?: number
  bestTrade?: number
  worstTrade?: number
  avgWin?: number
  avgLoss?: number
}

interface ResultMetric {
  label: string
  value: string
  tone: 'up' | 'down' | 'neutral'
}

export default function ResultCard({
  currency,
  netPnl = 2450,
  netPnlPct = 24.5,
  avgPnl = 245,
  todayPnl = 120,
  totalWon = 5200,
  totalLost = 2750,
  tradeCount = 24,
  winRate = 62.5,
}: Props) {
  const { t } = useT()
  const totalLostAbs = Math.abs(totalLost)
  const profitFactor =
    totalLostAbs > 0 ? totalWon / totalLostAbs : totalWon > 0 ? Number.POSITIVE_INFINITY : 0

  if (tradeCount === 0) {
    return <WidgetEmpty title={t('wres.title')} hint={t('wres.empty')} />
  }

  const metrics: ResultMetric[] = [
    {
      label: t('wres.winRate'),
      value: `${winRate.toFixed(0)}%`,
      tone: 'neutral',
    },
    {
      label: t('wres.profitFactor'),
      value: Number.isFinite(profitFactor) ? profitFactor.toFixed(2) : '\u221E',
      tone: profitFactor >= 1 ? 'up' : 'down',
    },
    {
      label: t('wres.metric.avgTrade'),
      value: formatSignedMoney(avgPnl, currency, true),
      tone: toneOf(avgPnl),
    },
    {
      label: t('wres.metric.today'),
      value: formatSignedMoney(todayPnl, currency, true),
      tone: toneOf(todayPnl),
    },
    {
      label: t('wres.metric.grossWon'),
      value: formatSignedMoney(Math.abs(totalWon), currency, true),
      tone: 'up',
    },
    {
      label: t('wres.metric.grossLost'),
      value: formatSignedMoney(-totalLostAbs, currency, true),
      tone: 'down',
    },
  ]

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="liquid-glass flex h-full min-h-0 flex-col overflow-hidden rounded-2xl p-5"
    >
      <div className="flex items-center justify-between gap-4">
        <h3 className="text-[13px] font-semibold tracking-[-0.01em] text-ink-50">
          {t('wres.title')}
        </h3>
        <span className="shrink-0 font-mono text-[10.5px] font-semibold tabular-nums text-ink-50">
          {t('wres.tradeCount', { n: tradeCount })}
        </span>
      </div>

      <div className="mt-4">
        <div
          className={`truncate font-mono text-[32px] font-semibold leading-none tracking-[-0.03em] tabular-nums ${toneClass(netPnl)}`}
          title={formatSignedMoney(netPnl, currency)}
        >
          {formatSignedMoney(netPnl, currency)}
        </div>
        <div className={`mt-1.5 font-mono text-[13px] font-semibold tabular-nums ${toneClass(netPnlPct)}`}>
          {formatSignedPercent(netPnlPct)}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-3 border-y border-ink-500">
        {metrics.map((metric, index) => (
          <div
            key={metric.label}
            className={[
              'min-w-0 px-2.5 py-3',
              index % 3 !== 2 ? 'border-r border-ink-500' : '',
              index < 3 ? 'border-b border-ink-500' : '',
            ].join(' ')}
          >
            <span className="block truncate text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink-100">
              {metric.label}
            </span>
            <span className={`mt-1.5 block truncate font-mono text-[15px] font-semibold leading-none tabular-nums ${toneClassName(metric.tone)}`}>
              {metric.value}
            </span>
          </div>
        ))}
      </div>
    </motion.div>
  )
}

function formatSignedMoney(value: number, currency: Currency, compact = false): string {
  const sign = value > 0 ? '+' : value < 0 ? '-' : ''
  return `${sign}${formatMoney(Math.abs(Math.round(value)), currency, { compact })}`
}

function formatSignedPercent(value: number): string {
  const sign = value > 0 ? '+' : value < 0 ? '-' : ''
  return `${sign}${Math.abs(value).toFixed(2)}%`
}

function toneOf(value: number): ResultMetric['tone'] {
  if (value > 0) return 'up'
  if (value < 0) return 'down'
  return 'neutral'
}

function toneClass(value: number): string {
  return toneClassName(toneOf(value))
}

function toneClassName(tone: ResultMetric['tone']): string {
  if (tone === 'up') return 'text-up'
  if (tone === 'down') return 'text-down'
  return 'text-ink-50'
}
