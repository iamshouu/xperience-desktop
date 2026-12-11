import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts'
import { realizedR, type ComputedTrade } from '../lib/trades'
import type { Currency } from '../lib/profile'
import { formatMoney } from '../lib/profile'
import { useT } from '../hooks/useT'


interface Props {
  trades: ComputedTrade[]
  avgPnl?: number
  winRate?: number
  currency?: Currency
}

const START_ANGLE = 180
const END_ANGLE = 0

const RED = 'var(--color-down)'
const GREEN = 'var(--color-up)'

const ZONE_DATA = [
  { name: 'red', value: 1, fill: RED },
  { name: 'green', value: 2, fill: GREEN },
]

const RR_SCALE_MAX = 3
function markerRotation(rr: number): number {
  const clamped = Math.max(0, Math.min(RR_SCALE_MAX, rr))
  return -90 + (clamped / RR_SCALE_MAX) * 180
}

export default function AvgRRChart({
  trades,
  avgPnl = 0,
  winRate = 0,
  currency = 'USD',
}: Props) {
  const { t } = useT()
  const stats = useMemo(() => {
    const rs = trades.filter((t) => t.status === 'closed').map((t) => realizedR(t))
    if (rs.length === 0) return { count: 0, ratio: 0 }
    const winRs = rs.filter((r) => r > 0)
    const lossRs = rs.filter((r) => r < 0)
    const avgWin = winRs.length ? winRs.reduce((a, b) => a + b, 0) / winRs.length : 0
    const avgLossAbs = lossRs.length ? Math.abs(lossRs.reduce((a, b) => a + b, 0) / lossRs.length) : 0
    const ratio = avgLossAbs > 0 ? avgWin / avgLossAbs : avgWin
    return { count: rs.length, ratio }
  }, [trades])

  const verdict = useMemo(() => {
    const m = stats.ratio
    if (m >= 2) return { label: t('warr.verdict.excellent'), color: GREEN }
    if (m >= 1.5) return { label: t('warr.verdict.strong'), color: GREEN }
    if (m >= 1) return { label: t('warr.verdict.sustainable'), color: GREEN }
    if (m >= 0.5) return { label: t('warr.verdict.thin'), color: RED }
    return { label: t('warr.verdict.risky'), color: RED }
  }, [stats.ratio, t])

  const userZone: 'red' | 'green' = verdict.color === GREEN ? 'green' : 'red'
  const [hoveredZone, setHoveredZone] = useState<'red' | 'green' | null>(null)
  const [cursor, setCursor] = useState({ x: 0, y: 0 })

  const gaugeChart = useMemo(
    () => (
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <PieChart>
          <Pie
            data={ZONE_DATA}
            dataKey="value"
            cx="50%"
            cy="100%"
            startAngle={START_ANGLE}
            endAngle={END_ANGLE}
            innerRadius="172%"
            outerRadius="200%"
            paddingAngle={2}
            cornerRadius={3}
            stroke="none"
            isAnimationActive={false}
            onMouseEnter={(_, index) =>
              setHoveredZone(ZONE_DATA[index].name as 'red' | 'green')
            }
            onMouseLeave={() => setHoveredZone(null)}
          >
            {ZONE_DATA.map((z) => (
              <Cell key={z.name} fill={z.fill} style={{ cursor: 'pointer' }} />
            ))}
          </Pie>
        </PieChart>
      </ResponsiveContainer>
    ),
    [],
  )

  if (stats.count === 0) {
    return (
      <div className="flex h-full flex-col min-h-0">
        <span className="text-[13px] font-semibold tracking-[-0.01em] text-ink-50">
          {t('warr.title')}
        </span>
        <div className="flex-1 flex items-center justify-center text-center text-[12.5px] text-ink-100 px-3">
          {t('warr.empty')}
        </div>
      </div>
    )
  }

  const avgPositive = avgPnl >= 0

  return (
    <div className="flex h-full flex-col min-h-0">
      <span className="text-[13px] font-semibold tracking-[-0.01em] text-ink-50">
        {t('warr.title')}
      </span>

      <p className="mt-2.5 text-[13px] leading-relaxed text-ink-100">
        {t('warr.subtitle.before')}{' '}
        <span
          className="font-mono font-semibold"
          style={{ color: avgPositive ? GREEN : RED }}
        >
          {avgPositive ? '+' : '−'}
          {formatMoney(Math.abs(Math.round(avgPnl)), currency, { compact: true })}
        </span>{' '}
        {t('warr.subtitle.middle')} <span className="font-semibold text-ink-50">{winRate.toFixed(0)}%</span>{' '}
        {t('warr.subtitle.after')}
      </p>

      <div className="flex-1 min-h-0 mt-1 flex items-end justify-center">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.45, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
          style={{ transformOrigin: 'bottom center' }}
          className="rr-gauge relative w-[85%] max-h-full aspect-[2/1]"
          data-hover={hoveredZone ?? undefined}
          onMouseMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect()
            const halfW = 100
            const x = Math.min(Math.max(e.clientX - r.left, halfW), r.width - halfW)
            setCursor({ x, y: e.clientY - r.top })
          }}
          onMouseLeave={() => setHoveredZone(null)}
        >
          {gaugeChart}

          <motion.div
            className="pointer-events-none absolute bottom-0 left-1/2 z-10"
            style={{ height: '82%', width: 0, transformOrigin: 'bottom center' }}
            initial={{ rotate: -90 }}
            animate={{ rotate: markerRotation(stats.ratio) }}
            transition={{ type: 'spring', stiffness: 80, damping: 14, delay: 0.3 }}
          >
            <div
              className="absolute left-1/2 top-0 -translate-x-1/2 rounded-full"
              style={{
                width: 3,
                height: '32%',
                background: 'var(--color-ink-50)',
                boxShadow: 'none',
              }}
            />
          </motion.div>

          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-end pb-[14%] leading-tight">
            <div className="flex flex-col items-center">
              <span
                className="font-mono text-[26px] leading-none tracking-[-0.02em] text-ink-50"
                style={{ fontWeight: 600 }}
              >
                {stats.ratio.toFixed(2)}
              </span>
              <motion.span
                initial={{ opacity: 0, y: 3 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.4 }}
                className="mt-1 whitespace-nowrap text-[12px]"
                style={{ color: verdict.color, fontWeight: 500 }}
              >
                {verdict.label}
              </motion.span>
            </div>
          </div>

          <AnimatePresence>
            {hoveredZone && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.12, ease: 'easeOut' }}
                style={{ left: cursor.x, top: cursor.y }}
                className="pointer-events-none absolute z-20 w-max max-w-[220px] -translate-x-1/2 translate-y-[calc(-100%_-_12px)] rounded-lg border border-ink-500 bg-ink-950/92 px-3 py-1.5 text-center shadow-[0_12px_28px_-16px_rgba(0,0,0,0.55)] backdrop-blur-sm"
              >
                <div
                  className="text-[10.5px] font-medium leading-none"
                  style={{ color: hoveredZone === 'green' ? GREEN : RED }}
                >
                  {hoveredZone === 'green' ? t('warr.zone.profit') : t('warr.zone.risk')}
                </div>
                {userZone === hoveredZone ? (
                  <div
                    className="mt-1 flex items-center justify-center gap-1 text-[9.5px] font-medium leading-none"
                    style={{ color: hoveredZone === 'green' ? GREEN : RED }}
                  >
                    <span
                      className="inline-block h-1 w-1 rounded-full"
                      style={{ background: hoveredZone === 'green' ? GREEN : RED }}
                    />
                    {hoveredZone === 'green'
                      ? t('warr.youAreInProfit')
                      : t('warr.youAreInRisk')}
                  </div>
                ) : (
                  <div className="mt-1 text-[10.5px] leading-snug text-ink-100">
                    {hoveredZone === 'green'
                      ? t('warr.rewardBeatsRisk')
                      : t('warr.riskBeatsReward')}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </div>
    </div>
  )
}
