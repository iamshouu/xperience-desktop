import { motion } from 'motion/react'
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useT } from '../hooks/useT'
import { formatMoney, type Currency } from '../lib/profile'
import MetricInfoModal from './MetricInfoModal'
import WidgetEmpty from './WidgetEmpty'

interface Props {
  equity: number[]
  netPnl: number
  currency: Currency
  chartInitialDimension?: { width: number; height: number }
  chartAnimationActive?: boolean
}

const DOWN = 'var(--color-down)'

function computeDD(equity: number[]) {
  let peak = equity[0] ?? 0
  let maxDDMoney = 0
  let maxDDPct = 0
  let longest = 0
  let runStart = -1
  let runDepth = 0
  const depths: number[] = []
  const series: { i: number; dd: number; money: number }[] = []
  equity.forEach((bal, i) => {
    if (bal >= peak) {
      if (runStart >= 0) {
        depths.push(runDepth)
        longest = Math.max(longest, i - runStart)
      }
      runStart = -1
      runDepth = 0
      peak = bal
    }
    const ddMoney = Math.max(0, peak - bal)
    const ddPct = peak > 0 ? (ddMoney / peak) * 100 : 0
    if (ddMoney > 0) {
      if (runStart < 0) runStart = i
      runDepth = Math.max(runDepth, ddMoney)
    }
    maxDDMoney = Math.max(maxDDMoney, ddMoney)
    maxDDPct = Math.max(maxDDPct, ddPct)
    series.push({ i, dd: -ddPct, money: ddMoney })
  })
  if (runStart >= 0) {
    depths.push(runDepth)
    longest = Math.max(longest, equity.length - runStart)
  }
  const avgDD = depths.length ? depths.reduce((a, b) => a + b, 0) / depths.length : 0
  return { maxDDMoney, maxDDPct, avgDD, longest, series }
}

function recoveryTier(rf: number): { key: string; color: string } {
  if (rf === Infinity || rf >= 3) return { key: 'wrdd.tierStrong', color: 'var(--tier-strong)' }
  if (rf >= 1.5) return { key: 'wrdd.tierSolid', color: 'var(--tier-solid)' }
  if (rf >= 1) return { key: 'wrdd.tierOk', color: 'var(--tier-ok)' }
  return { key: 'wrdd.tierRisky', color: 'var(--tier-risky)' }
}

export default function RiskDrawdownCard({
  equity,
  netPnl,
  currency,
  chartInitialDimension,
  chartAnimationActive = true,
}: Props) {
  const { t } = useT()

  if (equity.length < 2) {
    return <WidgetEmpty title={t('wrdd.title')} hint={t('wrdd.empty')} />
  }

  const dd = computeDD(equity)
  const recovery = dd.maxDDMoney > 0 ? netPnl / dd.maxDDMoney : Infinity
  const tier = recoveryTier(recovery)
  const recoveryStr = recovery === Infinity ? '∞' : `${recovery.toFixed(2)}×`
  const minDd = Math.min(-0.01, ...dd.series.map((s) => s.dd))

  const info = (
    <MetricInfoModal
      title={t('wrdd.title')}
      sections={[
        { heading: t('minfo.whatIs'), body: t('wrdd.whatIs') },
        { heading: t('minfo.why'), body: t('wrdd.why') },
        { heading: t('minfo.howRead'), body: t('wrdd.howRead') },
      ]}
    />
  )

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="liquid-glass flex h-full flex-col overflow-hidden rounded-2xl p-5"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[13px] font-semibold tracking-[-0.01em] text-ink-50">{t('wrdd.title')}</span>
        {info}
      </div>

      <div className="mt-3 flex items-baseline gap-2.5">
        <span className="font-mono leading-none tabular-nums text-down" style={{ fontSize: 34, fontWeight: 600, letterSpacing: '-0.02em' }}>
          −{dd.maxDDPct.toFixed(1)}%
        </span>
        {dd.maxDDMoney > 0 && (
          <span className="font-mono text-[13px] font-medium tabular-nums text-down/80">
            −{formatMoney(Math.round(dd.maxDDMoney), currency)}
          </span>
        )}
      </div>
      <div className="mt-1.5 text-[12px] text-ink-100">{t('wrdd.plain')}</div>

      <div className="mt-3.5" style={{ height: 72 }}>
        <ResponsiveContainer
          width="100%"
          height="100%"
          minWidth={0}
          initialDimension={chartInitialDimension}
        >
          <AreaChart data={dd.series} margin={{ top: 10, right: 4, bottom: 2, left: 4 }}>
            <defs>
              <linearGradient id="rdd-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={DOWN} stopOpacity={0.10} />
                <stop offset="100%" stopColor={DOWN} stopOpacity={0.40} />
              </linearGradient>
            </defs>
            <XAxis dataKey="i" hide />
            <YAxis hide domain={[minDd * 1.1, 0]} />
            <Tooltip
              cursor={{ stroke: 'rgb(var(--overlay)/0.25)', strokeWidth: 1 }}
              allowEscapeViewBox={{ x: false, y: true }}
              isAnimationActive={false}
              wrapperStyle={{ outline: 'none', zIndex: 20 }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null
                const p = payload[0].payload as { i: number; dd: number; money: number }
                return (
                  <div className="rounded-lg border border-ink-500 bg-ink-950/92 px-2.5 py-1.5 shadow-[0_12px_30px_-12px_rgba(0,0,0,0.55)] backdrop-blur-sm">
                    <div className="font-mono text-[12.5px] font-semibold leading-none tabular-nums text-down">
                      {p.dd < 0 ? '−' : ''}{Math.abs(p.dd).toFixed(1)}%
                    </div>
                    <div className="mt-1 text-[10px] uppercase tracking-[0.1em] text-ink-100">
                      {p.money > 0 ? `−${formatMoney(Math.round(p.money), currency)}` : t('wrdd.atPeak')}
                    </div>
                  </div>
                )
              }}
            />
            <Area
              type="monotone"
              dataKey="dd"
              stroke={DOWN}
              strokeWidth={1.75}
              strokeOpacity={1}
              fill="url(#rdd-fill)"
              isAnimationActive={chartAnimationActive}
              animationDuration={700}
              animationEasing="ease-out"
              activeDot={{ r: 4, fill: 'var(--color-ink-900)', stroke: DOWN, strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-auto flex flex-col gap-2.5 border-t border-ink-500 pt-3.5">
        <Row label={t('wrdd.recovery')} value={recoveryStr} valueColor={tier.color} tag={t(tier.key)} />
        <Row label={t('wrdd.avgDD')} value={`−${formatMoney(Math.round(dd.avgDD), currency)}`} valueColor="var(--color-down)" />
        <Row label={t('wrdd.longest')} value={`${dd.longest} ${t('wcost.trades')}`} />
      </div>
    </motion.div>
  )
}

function Row({ label, value, valueColor, tag }: { label: string; value: string; valueColor?: string; tag?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-[12px] text-ink-100">{label}</span>
      <span className="flex items-baseline gap-1.5">
        {tag && <span className="text-[9.5px] font-semibold uppercase tracking-[0.12em]" style={{ color: valueColor }}>{tag}</span>}
        <span className="font-mono text-[12.5px] font-semibold leading-none tabular-nums text-ink-50" style={valueColor ? { color: valueColor } : undefined}>{value}</span>
      </span>
    </div>
  )
}
