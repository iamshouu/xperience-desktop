import { useMemo } from 'react'
import { motion } from 'motion/react'
import type { RiskPerTradeChartProps } from './RiskPerTradeChart.types'
import { calculateStats } from './RiskPerTradeChart.utils'
import { useT } from '../hooks/useT'
import WidgetEmpty from './WidgetEmpty'

export default function RiskPerTradeChart({
  data,
  maxRisk = 2,
}: RiskPerTradeChartProps) {
  const { t } = useT()
  const stats = useMemo(() => calculateStats(data, maxRisk), [data, maxRisk])

  if (data.length === 0) {
    return <WidgetEmpty title={t('wrisk.title')} hint={t('wrisk.empty')} />
  }

  const withinPct = Math.round(
    ((data.length - stats.overLimitCount) / data.length) * 100,
  )
  const disciplined = withinPct >= 80

  const heroColor =
    stats.avgRisk <= maxRisk
      ? 'var(--color-ink-50)'
      : stats.avgRisk <= maxRisk * 1.5
      ? 'var(--color-be)'
      : 'var(--color-down)'

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="liquid-glass flex h-full flex-col overflow-hidden rounded-2xl p-5"
    >
      <div className="flex items-baseline justify-between gap-3">
        <div className="flex items-baseline gap-2.5">
          <span className="text-[13px] font-semibold tracking-[-0.01em] text-ink-50">
            {t('wrisk.title')}
          </span>
          <span
            className={[
              'text-[10px] uppercase tracking-[0.18em]',
              disciplined && stats.avgRisk <= maxRisk ? 'text-ink-100' : 'text-down',
            ].join(' ')}
          >
            {disciplined && stats.avgRisk <= maxRisk
              ? t('wrisk.discipline')
              : t('wrisk.overrisk')}
          </span>
        </div>
        <span className="font-mono text-[10.5px] tabular-nums text-ink-100">
          {data.length} {data.length === 1 ? t('wrisk.trade') : t('wrisk.trades')}
        </span>
      </div>

      <div className="mt-5">
        <span
          className="font-mono leading-none tracking-[-0.02em]"
          style={{ fontSize: 38, fontWeight: 600, color: heroColor }}
        >
          {stats.avgRisk.toFixed(2)}
          <span className="ml-0.5" style={{ fontSize: 20, fontWeight: 600 }}>
            %
          </span>
        </span>
        <div className="mt-2.5 text-[12px] font-medium text-ink-100">
          {t('wrisk.avgRiskPerTrade')}
        </div>
      </div>

      <div className="mt-5 flex flex-col gap-2.5 border-t border-ink-500 pt-4">
        <StatRow
          label={t('wrisk.peakRisk')}
          value={`${stats.peakRisk.toFixed(2)}%`}
          tone={stats.peakRisk > maxRisk ? 'down' : 'plain'}
        />
        <StatRow
          label={t('wrisk.consistency')}
          value={`±${stats.stdev.toFixed(2)}`}
          tone="plain"
        />
        <StatRow
          label={t('wrisk.withinPlan')}
          value={`${withinPct}%`}
          tone={disciplined ? 'plain' : 'down'}
        />
        <StatRow label={t('wrisk.plannedLimit')} value={`≤ ${maxRisk.toFixed(2)}%`} tone="muted" />
      </div>
    </motion.div>
  )
}


function StatRow({
  label,
  value,
  tone,
}: {
  label: string
  value: string
  tone: 'plain' | 'down' | 'muted'
}) {
  const valueColor =
    tone === 'down'
      ? 'text-down'
      : tone === 'muted'
      ? 'text-ink-100'
      : 'text-ink-50'
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-[12px] text-ink-100">{label}</span>
      <span
        className={`font-mono text-[12.5px] font-semibold leading-none tabular-nums ${valueColor}`}
      >
        {value}
      </span>
    </div>
  )
}
