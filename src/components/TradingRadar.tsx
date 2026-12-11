import { useContext, useEffect, useMemo, useState } from 'react'
import { animate, motion } from 'motion/react'
import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart } from 'recharts'
import type { ComputedTrade } from '../lib/trades'
import { useT } from '../hooks/useT'
import { DragCloneContext } from './dragClone'
import WidgetEmpty from './WidgetEmpty'

export interface RadarMetric {
  metric: string
  value: number
  raw: string
  descKey: string
}

interface RadarDatum extends RadarMetric {
  desc: string
}

interface Props {
  trades: ComputedTrade[]
  minTrades?: number
}


function estimateR(t: ComputedTrade): number {
  if (t.rMultiple != null && Number.isFinite(t.rMultiple)) return t.rMultiple
  const r = t.effectiveResult
  if (r === 'be') return 0
  if (r === 'lose') return -1
  if (r === 'win') {
    if (t.rr != null && Number.isFinite(t.rr)) return Math.abs(t.rr)
    return 1
  }
  return 0
}

function computeRadarMetrics(trades: ComputedTrade[]): RadarMetric[] {
  const closed = trades.filter((t) => t.status === 'closed')

  let wins = 0
  let losses = 0
  for (const t of closed) {
    const r = t.effectiveResult
    if (r === 'win') wins += 1
    else if (r === 'lose') losses += 1
  }
  const decided = wins + losses
  const winRate = decided > 0 ? (wins / decided) * 100 : 0

  const winRs: number[] = []
  const lossRs: number[] = []
  const allRs: number[] = []
  for (const t of closed) {
    const r = estimateR(t)
    allRs.push(r)
    if (r > 0) winRs.push(r)
    else if (r < 0) lossRs.push(r)
  }

  const avgWinR =
    winRs.length > 0 ? winRs.reduce((a, b) => a + b, 0) / winRs.length : 0
  const avgLossAbs =
    lossRs.length > 0
      ? Math.abs(lossRs.reduce((a, b) => a + b, 0)) / lossRs.length
      : 0

  const rrRatio =
    avgLossAbs > 0 ? avgWinR / avgLossAbs : avgWinR > 0 ? avgWinR : 0
  const rrScore = Math.max(0, Math.min(100, (rrRatio / 3) * 100))

  let consistency = 0
  if (allRs.length >= 2) {
    const mean = allRs.reduce((a, b) => a + b, 0) / allRs.length
    const variance =
      allRs.reduce((a, b) => a + (b - mean) ** 2, 0) / allRs.length
    const stdev = Math.sqrt(variance)
    consistency = Math.max(0, Math.min(100, 100 - ((stdev - 0.5) / 2.5) * 100))
  }

  const withStop = closed.filter((t) => t.stop != null).length
  const slUsage = closed.length > 0 ? (withStop / closed.length) * 100 : 0

  const expectancy =
    allRs.length > 0 ? allRs.reduce((a, b) => a + b, 0) / allRs.length : 0
  const expScore =
    allRs.length > 0
      ? Math.max(0, Math.min(100, ((expectancy + 0.5) / 1.5) * 100))
      : 0

  const grossWinR = winRs.reduce((sum, r) => sum + r, 0)
  const grossLossR = Math.abs(lossRs.reduce((sum, r) => sum + r, 0))
  const profitFactor = grossLossR > 0 ? grossWinR / grossLossR : grossWinR > 0 ? 2 : 0
  const profitFactorScore = Math.max(0, Math.min(100, (profitFactor / 2) * 100))

  return [
    {
      metric: 'wrad.winRate',
      value: winRate,
      raw: decided > 0 ? `${winRate.toFixed(0)}%` : '—',
      descKey: 'wrad.winRate.desc',
    },
    {
      metric: 'R:R',
      value: rrScore,
      raw: avgLossAbs > 0 || avgWinR > 0 ? rrRatio.toFixed(2) : '—',
      descKey: 'wrad.rr.desc',
    },
    {
      metric: 'wrad.consistency',
      value: consistency,
      raw: allRs.length >= 2 ? Math.round(consistency).toString() : '—',
      descKey: 'wrad.consistency.desc',
    },
    {
      metric: 'wrad.slUsage',
      value: slUsage,
      raw: closed.length > 0 ? `${slUsage.toFixed(0)}%` : '—',
      descKey: 'wrad.slUsage.desc',
    },
    {
      metric: 'wrad.expectancy',
      value: expScore,
      raw:
        allRs.length > 0
          ? `${expectancy >= 0 ? '+' : ''}${expectancy.toFixed(2)}R`
          : '—',
      descKey: 'wrad.expectancy.desc',
    },
    {
      metric: 'wrad.profitFactor',
      value: profitFactorScore,
      raw: grossWinR > 0 || grossLossR > 0 ? profitFactor.toFixed(2) : '—',
      descKey: 'wrad.profitFactor.desc',
    },
  ]
}


interface Tier {
  label: string
  color: string
}

function tierForScore(score: number): Tier {
  if (score >= 90) return { label: 'wrad.tierElite',      color: 'var(--tier-strong)' }
  if (score >= 75) return { label: 'wrad.tierPro',        color: 'var(--tier-solid)' }
  if (score >= 55) return { label: 'wrad.tierConsistent', color: 'var(--color-ink-50)' }
  if (score >= 30) return { label: 'wrad.tierDeveloping', color: 'var(--tier-ok)' }
  return                  { label: 'wrad.tierBeginner',   color: 'var(--tier-risky)' }
}


let lastSettledScore: number | null = null

function ScoreCounter({ target, color }: { target: number; color: string }) {
  const isClone = useContext(DragCloneContext)
  const [v, setV] = useState(() => lastSettledScore ?? 0)
  useEffect(() => {
    const from = lastSettledScore ?? 0
    if (isClone || Math.round(from) === Math.round(target)) {
      const frame = requestAnimationFrame(() => {
        setV(target)
        lastSettledScore = target
      })
      return () => cancelAnimationFrame(frame)
    }
    let controls: ReturnType<typeof animate> | null = null
    const raf = requestAnimationFrame(() => {
      controls = animate(from, target, {
        duration: 0.72,
        ease: [0.22, 1, 0.36, 1],
        onUpdate: (latest) => {
          setV(latest)
          lastSettledScore = latest
        },
      })
    })
    return () => {
      cancelAnimationFrame(raf)
      controls?.stop()
    }
  }, [target, isClone])

  return <span style={{ color }}>{Math.round(v)}</span>
}


export default function TradingRadar({ trades, minTrades = 3 }: Props) {
  const { t } = useT()
  const isClone = useContext(DragCloneContext)
  const closedCount = useMemo(
    () => trades.filter((t) => t.status === 'closed').length,
    [trades],
  )

  const metricsRaw = useMemo(() => computeRadarMetrics(trades), [trades])
  const metrics = useMemo<RadarDatum[]>(
    () => metricsRaw.map((m) => ({ ...m, metric: t(m.metric), desc: t(m.descKey) })),
    [metricsRaw, t],
  )
  const score = useMemo(
    () =>
      metrics.length
        ? Math.round(metrics.reduce((s, m) => s + m.value, 0) / metrics.length)
        : 0,
    [metrics],
  )
  const tier = useMemo(() => tierForScore(score), [score])
  const chartData = useMemo(
    () => metrics.map((metric) => ({
      ...metric,
      subject: metric.metric,
      profile: metric.value * 1.5,
      composite: score * 1.5,
    })),
    [metrics, score],
  )

  if (closedCount < minTrades) {
    return <WidgetEmpty title={t('wrad.title')} hint={t('wrad.empty', { n: minTrades })} />
  }

  return (
    <motion.div
      initial={isClone ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="liquid-glass flex h-full flex-col overflow-hidden rounded-2xl p-5"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="text-[13px] font-semibold tracking-[-0.01em] text-ink-50">{t('wrad.title')}</div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="inline-flex items-center gap-1.5 text-[9.5px] font-semibold uppercase tracking-[0.13em]" style={{ color: tier.color }}>
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: tier.color }} />
              {t(tier.label)}
            </span>
            <span className="text-[9.5px] font-medium uppercase tracking-[0.1em] text-ink-200">{closedCount} {t('wrad.tradesLabel')}</span>
          </div>
        </div>
        <div className="shrink-0 rounded-lg border border-[rgb(var(--overlay)/0.1)] bg-[rgb(var(--overlay)/0.035)] px-2.5 py-2 text-right">
          <div className="font-mono text-[23px] font-medium leading-none tracking-[-0.035em] tabular-nums" style={{ color: tier.color }}>
            <ScoreCounter target={score} color={tier.color} />
            <span className="ml-0.5 text-[10px] text-ink-200">/100</span>
          </div>
          <div className="mt-1 text-[8px] font-medium uppercase tracking-[0.11em] text-ink-200">{t('wrad.composite')}</div>
        </div>
      </div>

      <div className="mt-1 min-h-[210px] flex-1">
        <RadarChart
          style={{ width: '100%', height: '100%', minHeight: '210px' }}
          responsive
          outerRadius="74%"
          data={chartData}
          margin={{ top: 10, right: 28, bottom: 8, left: 28 }}
        >
          <PolarGrid stroke="rgb(var(--overlay) / 0.2)" />
          <PolarAngleAxis
            dataKey="subject"
            tick={{ fill: 'var(--color-ink-100)', fontSize: 10, fontWeight: 500 }}
          />
          <PolarRadiusAxis
            angle={30}
            domain={[0, 150]}
            tick={false}
            axisLine={false}
          />
          <Radar name={t('wrad.title')} dataKey="profile" stroke="#82ca9d" fill="#82ca9d" fillOpacity={0.6} isAnimationActive={false} />
          <Radar name={t('wrad.composite')} dataKey="composite" stroke="#8884d8" fill="transparent" fillOpacity={0} isAnimationActive={false} />
        </RadarChart>
      </div>
    </motion.div>
  )
}
