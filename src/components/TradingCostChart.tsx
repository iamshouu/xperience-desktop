import { useMemo, useState } from 'react'
import { Cell, Label, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import type { LabelProps, PieLabelRenderProps, TooltipContentProps } from 'recharts'
import { realizedPnl } from '../lib/trades'
import type { ComputedTrade } from '../lib/trades'
import type { Currency } from '../lib/profile'
import { formatMoney } from '../lib/profile'
import { useT } from '../hooks/useT'
import WidgetEmpty from './WidgetEmpty'
import './TradingCostChart.css'


const PALETTE = [
  'var(--pairs-series-1)',
  'var(--pairs-series-2)',
  'var(--pairs-series-3)',
  'var(--pairs-series-4)',
  'var(--pairs-series-5)',
  'var(--pairs-series-6)',
  'var(--pairs-series-7)',
  'var(--pairs-series-8)',
]

const CALLOUT_OUTER_OFFSET = 12

type Criterion = 'pnl' | 'winrate' | 'rr'
const CRITERIA: { id: Criterion; label: string }[] = [
  { id: 'pnl', label: 'P&L' },
  { id: 'winrate', label: 'Win rate' },
  { id: 'rr', label: 'R:R' },
]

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

interface PairStat {
  symbol: string
  count: number
  wins: number
  losses: number
  winRate: number
  rr: number
  netPnl: number
  earned: number
  lost: number
  color: string
}

type PairRingDatum = PairStat & { m: number }

export default function TradingCostChart({
  trades,
  currency = 'USD',
  capitalFor,
}: {
  trades: ComputedTrade[]
  currency?: Currency
  capitalFor: (t: ComputedTrade) => number
}) {
  const { t } = useT()
  const [criterion, setCriterion] = useState<Criterion>('pnl')

  const pairs = useMemo<PairStat[]>(() => {
    const map = new Map<
      string,
      {
        count: number
        wins: number
        losses: number
        winRs: number[]
        lossRs: number[]
        earned: number
        lost: number
      }
    >()
    for (const t of trades) {
      if (!t.symbol) continue
      if (t.status !== 'closed') continue
      const m =
        map.get(t.symbol) ??
        { count: 0, wins: 0, losses: 0, winRs: [], lossRs: [], earned: 0, lost: 0 }
      m.count += 1
      const res = t.effectiveResult
      if (res === 'win') m.wins += 1
      else if (res === 'lose') m.losses += 1
      const r = estimateR(t)
      if (r > 0) m.winRs.push(r)
      else if (r < 0) m.lossRs.push(r)
      const pnl = realizedPnl(t, capitalFor(t))
      if (pnl != null) {
        if (pnl > 0) m.earned += pnl
        else if (pnl < 0) m.lost += Math.abs(pnl)
      }
      map.set(t.symbol, m)
    }
    return [...map.entries()]
      .sort((a, b) => b[1].count - a[1].count)
      .map(([symbol, v], i) => {
        const decided = v.wins + v.losses
        const avgWin =
          v.winRs.length > 0
            ? v.winRs.reduce((a, b) => a + b, 0) / v.winRs.length
            : 0
        const avgLossAbs =
          v.lossRs.length > 0
            ? Math.abs(v.lossRs.reduce((a, b) => a + b, 0)) / v.lossRs.length
            : 0
        const rr =
          avgLossAbs > 0 ? avgWin / avgLossAbs : avgWin > 0 ? avgWin : 0
        return {
          symbol,
          count: v.count,
          wins: v.wins,
          losses: v.losses,
          winRate: decided > 0 ? (v.wins / decided) * 100 : 0,
          rr,
          netPnl: v.earned - v.lost,
          earned: v.earned,
          lost: v.lost,
          color: PALETTE[i % PALETTE.length],
        }
      })
  }, [trades, capitalFor])

  const totalTrades = pairs.reduce((s, p) => s + p.count, 0)

  const metricSize = (p: PairStat): number => {
    if (criterion === 'winrate') return Math.max(0, p.winRate)
    if (criterion === 'rr') return Math.max(0, p.rr)
    // A loss must still occupy a slice. Otherwise the P&L ring can hide all
    // losing pairs and incorrectly look like one undivided positive result.
    return Math.abs(p.netPnl)
  }
  const fmtMetric = (p: PairStat): string => {
    if (criterion === 'winrate') return `${Math.round(p.winRate)}%`
    if (criterion === 'rr') return p.rr.toFixed(2)
    return `${p.netPnl >= 0 ? '+' : '−'}${formatMoney(Math.abs(Math.round(p.netPnl)), currency, { compact: true })}`
  }
  const metricColor = (p: PairStat): string => {
    if (criterion === 'pnl') return p.netPnl >= 0 ? 'var(--pairs-positive)' : 'var(--pairs-negative)'
    if (criterion === 'rr') return p.rr >= 1 ? 'var(--pairs-positive)' : 'var(--pairs-negative)'
    return 'var(--pairs-text)'
  }
  const ringData = useMemo<PairRingDatum[]>(() => {
    const sized = pairs.map((p) => ({ ...p, m: metricSize(p) }))
    const anyPositive = sized.some((p) => p.m > 0)
    return anyPositive
      ? sized.filter((p) => p.m > 0)
      : pairs.map((p) => ({ ...p, m: p.count })).filter((p) => p.m > 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pairs, criterion])
  const centerValue = useMemo(() => {
    if (criterion === 'pnl') {
      const value = pairs.reduce((sum, pair) => sum + pair.netPnl, 0)
      return `${value >= 0 ? '+' : '−'}${formatMoney(Math.abs(Math.round(value)), currency, { compact: true })}`
    }
    if (criterion === 'winrate') {
      const wins = pairs.reduce((sum, pair) => sum + pair.wins, 0)
      const losses = pairs.reduce((sum, pair) => sum + pair.losses, 0)
      return wins + losses > 0 ? `${((wins / (wins + losses)) * 100).toFixed(1)}%` : '—'
    }
    const weightedRr = totalTrades > 0
      ? pairs.reduce((sum, pair) => sum + pair.rr * pair.count, 0) / totalTrades
      : 0
    return weightedRr.toFixed(2)
  }, [criterion, currency, pairs, totalTrades])
  const tradeLabel = t('wcost.trade')
  const tradesLabel = t('wcost.trades')
  const winRateLabel = t('wcost.winRate')

  if (pairs.length === 0) {
    return <WidgetEmpty title={t('wcost.title')} hint={t('wcost.empty')} />
  }

  return (
    <div className="trading-cost-card flex h-full flex-col overflow-hidden rounded-2xl p-5" data-criterion={criterion}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-baseline gap-2.5">
          <span className="trading-cost-card__title text-[13px] font-semibold tracking-[-0.01em]">
            {t('wcost.title')}
          </span>
          <span className="trading-cost-card__count font-mono text-[10px] tabular-nums">
            {totalTrades} {totalTrades === 1 ? t('wcost.trade') : t('wcost.trades')}
          </span>
        </div>
        <div className="xp-segmented trading-cost-card__criteria flex shrink-0 rounded-lg p-0.5">
          {CRITERIA.map((c) => {
            const active = criterion === c.id
            return (
              <button aria-pressed={active}
                key={c.id}
                type="button"
                onClick={() => setCriterion(c.id)}
                className={[
                  'trading-cost-card__criterion rounded-md px-2 py-1 text-[10.5px] font-medium tracking-[0.01em] transition-colors',
                  active ? 'is-active' : '',
                ].join(' ')}
              >
                {c.label}
              </button>
            )
          })}
        </div>
      </div>

      <div className="trading-cost-chart mt-1 h-[244px] shrink-0 [&_.recharts-surface]:overflow-visible">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <PieChart margin={{ top: 4, right: 30, bottom: 4, left: 30 }}>
              <Pie
                data={ringData}
                dataKey="m"
                nameKey="symbol"
                cx="50%"
                cy="50%"
                innerRadius="55%"
                outerRadius="78%"
                paddingAngle={ringData.length > 1 ? 3 : 0}
                cornerRadius={4}
                stroke="none"
                startAngle={90}
                endAngle={-270}
                isAnimationActive={false}
                labelLine={false}
                label={(props) => {
                  // Keep the callout datum in the same order as Pie's cells
                  // so its copy and colour always refer to one sector.
                  const pair = ringData[props.index]
                  return pair ? <PairCallout {...props} pair={pair} ringData={ringData} /> : null
                }}
              >
                {ringData.map((s) => (
                  <Cell key={s.symbol} className="trading-cost-card__sector" fill={s.color} />
                ))}
                <Label
                  content={(
                    <PairCenterLabel
                      centerValue={centerValue}
                      totalTrades={totalTrades}
                      tradesLabel={totalTrades === 1 ? tradeLabel : tradesLabel}
                    />
                  )}
                />
              </Pie>
              <Tooltip
                content={(
                  <PairHoverCard
                    currency={currency}
                    formatMetric={fmtMetric}
                    metricColor={metricColor}
                    tradeLabel={tradeLabel}
                    tradesLabel={tradesLabel}
                    winRateLabel={winRateLabel}
                  />
                )}
                cursor={false}
                isAnimationActive={false}
                animationDuration={0}
                allowEscapeViewBox={{ x: false, y: false }}
                wrapperStyle={{ outline: 'none', zIndex: 20 }}
              />
          </PieChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

function PairCenterLabel({
  viewBox,
  centerValue,
  totalTrades,
  tradesLabel,
}: LabelProps & {
  centerValue: string
  totalTrades: number
  tradesLabel: string
}) {
  if (!viewBox || !('cx' in viewBox) || !('cy' in viewBox)) return null
  const { cx, cy } = viewBox
  if (typeof cx !== 'number' || typeof cy !== 'number') return null

  return (
    <g className="trading-cost-card__center-label">
      <text
        x={cx}
        y={cy - 8}
        textAnchor="middle"
        dominantBaseline="central"
        fill="var(--pairs-text)"
        fontFamily="var(--font-mono)"
        fontSize={centerValue.length > 9 ? 17 : 23}
        fontWeight={500}
        letterSpacing="-0.8"
      >
        {centerValue}
      </text>
      <text
        x={cx}
        y={cy + 14}
        textAnchor="middle"
        dominantBaseline="central"
        fill="var(--pairs-muted)"
        fontFamily="var(--font-sans)"
        fontSize={8}
        fontWeight={600}
        letterSpacing="0.8"
      >
        {totalTrades} {tradesLabel.toLowerCase()}
      </text>
    </g>
  )
}

function resolveCalloutOffset(
  ringData: PairRingDatum[],
  index: number,
  outerRadius: number,
): number {
  const baseRadius = outerRadius + CALLOUT_OUTER_OFFSET
  if (ringData.length < 2) return baseRadius

  const total = ringData.reduce((sum, entry) => sum + entry.m, 0)
  if (!Number.isFinite(total) || total <= 0) return baseRadius

  const paddingAngle = 3
  const availableAngle = 360 - ringData.length * paddingAngle
  let previousEndAngle = 90
  const callouts = ringData.map((entry, entryIndex) => {
    const startAngle = entryIndex === 0 ? 90 : previousEndAngle - paddingAngle
    const endAngle = startAngle - (entry.m / total) * availableAngle
    previousEndAngle = endAngle
    const radians = (Math.PI / 180) * ((startAngle + endAngle) / 2)
    const sin = Math.sin(radians)
    const cos = Math.cos(radians)

    return {
      index: entryIndex,
      sin,
      isRight: cos >= 0,
      // A relative Y coordinate is enough to place labels at least one line
      // height apart. Any correction is later applied on this same radius.
      y: -sin * baseRadius,
    }
  })

  const target = callouts[index]
  if (!target || Math.abs(target.sin) < 0.2) return baseRadius

  const sameHalf = callouts
    .filter((entry) => entry.isRight === target.isRight && Math.sign(entry.sin) === Math.sign(target.sin))
    .sort((a, b) => a.y - b.y)
  if (sameHalf.length < 2) return baseRadius

  const minimumGap = 15
  const positioned = sameHalf.map((entry) => ({ ...entry }))

  if (target.sin < 0) {
    // Below the centre, later labels can be pushed farther down by extending
    // their own radial segment, never by adding a sideways kink.
    for (let entryIndex = 1; entryIndex < positioned.length; entryIndex += 1) {
      positioned[entryIndex].y = Math.max(
        positioned[entryIndex].y,
        positioned[entryIndex - 1].y + minimumGap,
      )
    }
  } else {
    // Above the centre, work from the bottom upward for the symmetric result.
    for (let entryIndex = positioned.length - 2; entryIndex >= 0; entryIndex -= 1) {
      positioned[entryIndex].y = Math.min(
        positioned[entryIndex].y,
        positioned[entryIndex + 1].y - minimumGap,
      )
    }
  }

  const adjusted = positioned.find((entry) => entry.index === index)
  if (!adjusted || Math.abs(adjusted.sin) < 0.2) return baseRadius

  const adjustedRadius = -adjusted.y / adjusted.sin
  return Math.min(Math.max(adjustedRadius, baseRadius), outerRadius + 34)
}

function PairCallout({
  cx,
  cy,
  outerRadius,
  midAngle = 0,
  index,
  pair,
  ringData,
}: PieLabelRenderProps & { pair: PairRingDatum; ringData: PairRingDatum[] }) {
  if (
    !pair ||
    typeof cx !== 'number' ||
    typeof cy !== 'number' ||
    typeof outerRadius !== 'number' ||
    typeof midAngle !== 'number'
  ) return null

  const radian = Math.PI / 180
  // Recharts measures Pie angles clockwise while SVG's Y axis grows down.
  // Subtracting this sine from cy anchors the callout on the same sector,
  // rather than mirroring it vertically onto another instrument.
  const sin = Math.sin(radian * midAngle)
  const cos = Math.cos(radian * midAngle)
  const isRight = cos >= 0
  // The Pie is centred in the ResponsiveContainer. Its cx therefore gives us
  // the full SVG width without needing another ResizeObserver just for labels.
  // Keep every callout inside that box: the card intentionally clips overflow
  // so labels must be laid out before they reach the widget texture.
  const chartWidth = Math.max(cx * 2, 1)
  const edgePadding = 10
  const textGap = 8
  const minimumHorizontalRun = 12
  const estimatedTextWidth = Math.max(34, pair.symbol.length * 6.8)
  const startX = cx + (outerRadius + 4) * cos
  const startY = cy - (outerRadius + 4) * sin
  // Begin at the sector's outer edge, move radially out of the ring, then
  // continue only farther away from it. A connector can therefore never turn
  // back over a sector or into its text.
  const calloutRadius = resolveCalloutOffset(ringData, index, outerRadius)
  const elbowX = cx + calloutRadius * cos
  const elbowY = cy - calloutRadius * sin
  const minTextX = edgePadding + estimatedTextWidth
  const maxTextX = chartWidth - edgePadding - estimatedTextWidth
  const preferredTextX = elbowX + (isRight ? 28 : -28)
  let textX: number
  let lineEndX: number

  if (isRight) {
    const minimumSafeTextX = elbowX + minimumHorizontalRun + textGap
    if (minimumSafeTextX <= maxTextX) {
      textX = Math.min(Math.max(preferredTextX, minimumSafeTextX), maxTextX)
      lineEndX = textX - textGap
    } else {
      textX = maxTextX
      lineEndX = elbowX
    }
  } else {
    const maximumSafeTextX = elbowX - minimumHorizontalRun - textGap
    if (maximumSafeTextX >= minTextX) {
      textX = Math.max(Math.min(preferredTextX, maximumSafeTextX), minTextX)
      lineEndX = textX + textGap
    } else {
      textX = minTextX
      lineEndX = elbowX
    }
  }

  const anchor = isRight ? 'start' : 'end'

  return (
    <g className="trading-cost-card__callout">
      <path
        d={`M${startX},${startY}L${elbowX},${elbowY}L${lineEndX},${elbowY}`}
        fill="none"
        stroke="var(--pairs-muted)"
        strokeWidth={1}
        strokeOpacity={0.82}
      />
      <text
        x={textX}
        y={elbowY + 3}
        textAnchor={anchor}
        fill="var(--pairs-muted)"
        fontFamily="var(--font-sans)"
        fontSize={10}
        fontWeight={500}
      >
        {pair.symbol}
      </text>
    </g>
  )
}

function PairHoverCard({
  active,
  payload,
  currency,
  formatMetric,
  metricColor,
  tradeLabel,
  tradesLabel,
  winRateLabel,
}: Partial<TooltipContentProps<number, string>> & {
  currency: Currency
  formatMetric: (pair: PairStat) => string
  metricColor: (pair: PairStat) => string
  tradeLabel: string
  tradesLabel: string
  winRateLabel: string
}) {
  const pair = payload?.[0]?.payload as PairRingDatum | undefined
  if (!active || !pair) return null

  const tradeCount = `${pair.count} ${pair.count === 1 ? tradeLabel : tradesLabel}`
  const pnl = `${pair.netPnl >= 0 ? '+' : '−'}${formatMoney(Math.abs(Math.round(pair.netPnl)), currency, { compact: true })}`

  return (
    <div className="trading-cost-card__tooltip">
      <div className="trading-cost-card__tooltip-head">
        <span className="trading-cost-card__tooltip-dot" style={{ background: pair.color }} />
        <span className="trading-cost-card__tooltip-symbol">{pair.symbol}</span>
        <span className="trading-cost-card__tooltip-value" style={{ color: metricColor(pair) }}>
          {formatMetric(pair)}
        </span>
      </div>
      <div className="trading-cost-card__tooltip-grid">
        <span>{tradeCount}</span>
        <span>{Math.round(pair.winRate)}% {winRateLabel}</span>
        <span>R:R {pair.rr.toFixed(2)}</span>
        <span style={{ color: pair.netPnl >= 0 ? 'var(--pairs-positive)' : 'var(--pairs-negative)' }}>P&amp;L {pnl}</span>
      </div>
    </div>
  )
}
