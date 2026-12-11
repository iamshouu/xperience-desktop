import { useMemo } from 'react'
import { motion } from 'motion/react'
import { Maximize2, Minimize2 } from 'lucide-react'
import { realizedR, type ComputedTrade } from '../lib/trades'
import { useT } from '../hooks/useT'
import { useTheme } from '../hooks/useTheme'
import WidgetEmpty from './WidgetEmpty'
import { SetupsChart, type SetupDatum } from './backtests/charts'
import { fmtR } from './backtests/terminal'

interface Props {
  trades: ComputedTrade[]
  expanded?: boolean
  onToggleExpanded?: () => void
}

interface SetupAccumulator {
  setup: string
  count: number
  wins: number
  losses: number
  sum: number
  grossWins: number
  grossLosses: number
}

const PAIRS_SETUP_PALETTE = {
  dark: { up: '#56a981', down: '#c97070', accent: '#8e9eae' },
  light: { up: '#246c4f', down: '#a95252', accent: '#61758c' },
} as const

function computeSetupRows(trades: ComputedTrade[]): SetupDatum[] {
  const aggregate = new Map<string, SetupAccumulator>()

  for (const trade of trades) {
    if (trade.status !== 'closed') continue
    const setup = trade.setup?.trim()
    if (!setup) continue
    const row = aggregate.get(setup) ?? {
      setup,
      count: 0,
      wins: 0,
      losses: 0,
      sum: 0,
      grossWins: 0,
      grossLosses: 0,
    }
    const tradeR = realizedR(trade)
    row.count += 1
    if (trade.effectiveResult === 'win') row.wins += 1
    if (trade.effectiveResult === 'lose') row.losses += 1
    row.sum += tradeR
    if (tradeR > 0) row.grossWins += tradeR
    if (tradeR < 0) row.grossLosses += Math.abs(tradeR)
    aggregate.set(setup, row)
  }

  return [...aggregate.values()]
    .map((row) => ({
      setup: row.setup,
      count: row.count,
      wins: row.wins,
      losses: row.losses,
      sum: row.sum,
      expectancy: row.count > 0 ? row.sum / row.count : 0,
      profitFactor: row.grossLosses > 0
        ? row.grossWins / row.grossLosses
        : row.grossWins > 0
          ? Number.POSITIVE_INFINITY
          : 0,
    }))
    .sort((a, b) => b.expectancy - a.expectancy || b.count - a.count)
}

export default function SetupsBreakdown({
  trades,
  expanded = false,
  onToggleExpanded,
}: Props) {
  const { t } = useT()
  const { theme } = useTheme()
  const rows = useMemo(() => computeSetupRows(trades), [trades])
  const totalTrades = rows.reduce((sum, row) => sum + row.count, 0)
  const resizeLabel = expanded ? t('wsetup.collapse') : t('wsetup.expand')
  const resizeControl = onToggleExpanded ? (
    <button
      type="button"
      aria-label={resizeLabel}
      title={resizeLabel}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation()
        onToggleExpanded()
      }}
      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface/70 px-2.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-ink-50 transition-colors hover:border-ink-100/50 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      {expanded ? <Minimize2 size={14} strokeWidth={1.8} /> : <Maximize2 size={14} strokeWidth={1.8} />}
      <span className="hidden xl:inline">{resizeLabel}</span>
    </button>
  ) : null

  if (rows.length === 0) {
    return (
      <div className="relative h-full">
        <WidgetEmpty title={t('wsetup.title')} hint={t('wsetup.empty')} />
        {resizeControl ? <div className="absolute right-4 top-4">{resizeControl}</div> : null}
      </div>
    )
  }

  return (
    <motion.div
      initial={onToggleExpanded ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="liquid-glass flex h-full min-h-0 flex-col overflow-hidden rounded-2xl p-5"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h3 className="text-[13px] font-semibold tracking-[-0.01em] text-ink-50">
            {t('wsetup.title')}
          </h3>
          <p className="mt-1 text-[11px] font-medium text-ink-100">
            {t('bt.report.setup.meta')}
          </p>
        </div>
        <div className="flex shrink-0 items-start gap-3">
          {resizeControl}
          <div className="text-right font-mono text-[11px] font-semibold tabular-nums text-ink-50">
            <div>
              {rows.length === 1
                ? t('wsetup.countOne', { n: rows.length })
                : t('wsetup.countMany', { n: rows.length })}
            </div>
            <div className="mt-1 text-ink-100">
              {totalTrades} {t('dash.tradeMany')}
            </div>
          </div>
        </div>
      </div>

      <div className="mt-3 min-h-0 flex-1">
        <SetupsChart
          rows={rows}
          format={fmtR}
          formatAxis={(value) => `${value > 0 ? '+' : ''}${Number(value.toFixed(1))}R`}
          height={expanded ? 500 : 360}
          palette={PAIRS_SETUP_PALETTE[theme]}
        />
      </div>
    </motion.div>
  )
}
