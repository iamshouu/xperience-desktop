import { useEffect, useRef, useState } from 'react'
import {
  createChart,
  ColorType,
  CrosshairMode,
  LineStyle,
  type IChartApi,
  type ISeriesApi,
  type ISeriesPrimitive,
  type ISeriesPrimitivePaneRenderer,
  type SeriesAttachedParameter,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts'
import { ArrowDownRight, ArrowUpRight, Maximize2 } from 'lucide-react'
import type { ComputedTrade } from '../lib/trades'
import { useT } from '../hooks/useT'
import { useTheme } from '../hooks/useTheme'

function wallEpochSec(date: string, hm?: string | null): number | null {
  if (!date || !hm || !/^\d{1,2}:\d{1,2}$/.test(hm)) return null
  const [y, m, d] = date.split('-').map(Number)
  if (!y || !m || !d) return null
  const [h, min] = hm.split(':').map(Number)
  return Math.floor(Date.UTC(y, m - 1, d, h, min, 0, 0) / 1000)
}

function tzOffsetSec(tz: string, atUtcMs: number): number {
  try {
    const dtf = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    })
    const map: Record<string, string> = {}
    for (const p of dtf.formatToParts(new Date(atUtcMs))) map[p.type] = p.value
    const asUTC = Date.UTC(+map.year, +map.month - 1, +map.day, +map.hour, +map.minute, +map.second)
    return Math.round((asUTC - atUtcMs) / 1000)
  } catch {
    return 0
  }
}

function wallToUtcSec(wallSec: number, timezone: string): number | null {
  const offsets = new Set([
    tzOffsetSec(timezone, (wallSec - 86400) * 1000),
    tzOffsetSec(timezone, wallSec * 1000),
    tzOffsetSec(timezone, (wallSec + 86400) * 1000),
  ])
  const candidates = [...offsets]
    .map((offset) => wallSec - offset)
    .filter((utcSec) => utcSec + tzOffsetSec(timezone, utcSec * 1000) === wallSec)
  return candidates.length > 0 ? Math.min(...candidates) : null
}

function themeColors() {
  const light =
    typeof document !== 'undefined' &&
    document.documentElement.getAttribute('data-theme') === 'light'
  return {
    up: light ? '#0f9d63' : '#10b77f',
    down: light ? '#d64545' : '#ef4343',
    upWick: light ? '#0f9d63' : '#10b77f',
    downWick: light ? '#d64545' : '#ef4343',
    surface: light ? '#eef0f5' : '#080808',
    buy: light ? '#0f9d63' : '#10b77f',
    sell: light ? '#d64545' : '#ef4343',
    pinTextBuy: light ? '#ffffff' : '#07110c',
    pinTextSell: light ? '#ffffff' : '#170909',
    pinRing: light ? '#e6e8ee' : '#080808',
    zoneUp: light ? 'rgba(15,157,99,0.08)' : 'rgba(16,183,127,0.07)',
    zoneDown: light ? 'rgba(214,69,69,0.08)' : 'rgba(239,67,67,0.07)',
    ink50: light ? '#0d0f12' : '#f2f2f2',
    ink300: light ? '#6a717c' : '#8c8c8c',
    grid: light ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.04)',
    border: light ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.06)',
  }
}

type ChartPalette = ReturnType<typeof themeColors>

function hexA(hex: string, a: number): string {
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  return `rgba(${r},${g},${b},${a})`
}

/* Canvas target passed to primitive renderers (re-derived from the renderer
 * signature so we don't import the transitive `fancy-canvas` dep directly). */
type DrawTarget = Parameters<ISeriesPrimitivePaneRenderer['draw']>[0]

/* A level rendered as an oval pill on the price axis (label + price). */
interface AxisLevel {
  price: number
  text: string
  tone: 'up' | 'down' | 'ink' | 'last'
}

interface OverlayOpts {
  side: 'long' | 'short'
  closed: boolean
  entry: number | null
  exit: number | null
  stop: number | null
  takeProfit: number | null
  entryTime: UTCTimestamp
  exitTime: UTCTimestamp
  levels: AxisLevel[]
  colors: ChartPalette
}

/* Draws the position over the candles the way trading terminals do: tinted
 * risk/reward zones between entry↔SL and entry↔TP, plus BUY/SELL pins with a
 * stem anchored at the exact fill price. Replaces the stock arrow markers,
 * which were too small to read. */
class TradeOverlay implements ISeriesPrimitive<Time> {
  private param: SeriesAttachedParameter<Time> | null = null
  private readonly o: OverlayOpts
  constructor(o: OverlayOpts) {
    this.o = o
  }
  attached(p: SeriesAttachedParameter<Time>) {
    this.param = p
  }
  detached() {
    this.param = null
  }
  updateAllViews() {}
  paneViews() {
    const p = this.param
    if (!p) return []
    const o = this.o

    const zones = {
      zOrder: () => 'bottom' as const,
      renderer: () => ({
        draw: (target: DrawTarget) => {
          target.useMediaCoordinateSpace((scope) => {
            const ctx = scope.context
            const w = scope.mediaSize.width
            if (o.entry == null) return
            const ts = p.chart.timeScale()
            const vr = ts.getVisibleRange()
            const clampX = (tm: UTCTimestamp): number | null => {
              const c = ts.timeToCoordinate(tm)
              if (c != null) return c
              if (!vr) return null
              return (tm as number) <= (vr.from as number) ? 0 : w
            }
            const x1 = clampX(o.entryTime)
            const x2 = clampX(o.exitTime)
            if (x1 == null || x2 == null || x2 - x1 < 1) return
            const yE = p.series.priceToCoordinate(o.entry)
            if (yE == null) return
            const zone = (price: number | null, fill: string) => {
              if (price == null) return
              const y = p.series.priceToCoordinate(price)
              if (y == null) return
              ctx.fillStyle = fill
              ctx.fillRect(x1, Math.min(yE, y), x2 - x1, Math.abs(y - yE))
            }
            zone(o.stop, o.colors.zoneDown)
            zone(o.takeProfit, o.colors.zoneUp)
          })
        },
      }),
    }

    const pins = {
      zOrder: () => 'top' as const,
      renderer: () => ({
        draw: (target: DrawTarget) => {
          target.useMediaCoordinateSpace((scope) => {
            const ctx = scope.context
            const h = scope.mediaSize.height
            const ts = p.chart.timeScale()
            const pin = (time: UTCTimestamp, price: number | null, kind: 'buy' | 'sell') => {
              if (price == null) return
              const x = ts.timeToCoordinate(time)
              const y = p.series.priceToCoordinate(price)
              if (x == null || y == null) return
              /* The badge must clear the whole bar, not just the fill price —
               * anchor it to the bar's high/low so it never sits on a candle. */
              let hi = price
              let lo = price
              const logical = ts.coordinateToLogical(x)
              if (logical != null) {
                const bar = p.series.dataByIndex(Math.round(logical)) as
                  | { high?: number; low?: number; value?: number }
                  | null
                if (bar) {
                  hi = bar.high ?? bar.value ?? price
                  lo = bar.low ?? bar.value ?? price
                }
              }
              const yHi = p.series.priceToCoordinate(hi) ?? y
              const yLo = p.series.priceToCoordinate(lo) ?? y
              const col = kind === 'buy' ? o.colors.buy : o.colors.sell
              const R = 7
              const gap = 7
              let dir = kind === 'buy' ? 1 : -1 // buy sits below the bar, sell above
              let cyC = dir === -1 ? yHi - gap - R : yLo + gap + R
              // flip to the other side of the bar if the badge would leave the pane
              if (dir === -1 && cyC - R < 2) {
                dir = 1
                cyC = yLo + gap + R
              } else if (dir === 1 && cyC + R > h - 2) {
                dir = -1
                cyC = yHi - gap - R
              }
              // stem: from the badge's inner edge toward the fill-price dot
              ctx.strokeStyle = col
              ctx.globalAlpha = 0.5
              ctx.lineWidth = 1
              ctx.beginPath()
              ctx.moveTo(x + 0.5, cyC + (dir === -1 ? R : -R))
              ctx.lineTo(x + 0.5, y + dir * 4)
              ctx.stroke()
              ctx.globalAlpha = 1
              // dot at the exact fill price
              ctx.beginPath()
              ctx.arc(x, y, 3, 0, Math.PI * 2)
              ctx.fillStyle = col
              ctx.fill()
              ctx.lineWidth = 1.5
              ctx.strokeStyle = o.colors.pinRing
              ctx.stroke()
              // miniature badge: a small circle with a single letter
              ctx.beginPath()
              ctx.arc(x, cyC, R, 0, Math.PI * 2)
              ctx.fillStyle = col
              ctx.fill()
              ctx.lineWidth = 1.4
              ctx.strokeStyle = o.colors.pinRing
              ctx.stroke()
              ctx.fillStyle = kind === 'buy' ? o.colors.pinTextBuy : o.colors.pinTextSell
              ctx.font = '700 8.5px ui-monospace, SFMono-Regular, Menlo, monospace'
              ctx.textAlign = 'center'
              ctx.textBaseline = 'middle'
              ctx.fillText(kind === 'buy' ? 'B' : 'S', x, cyC + 0.5)
            }
            const entryKind: 'buy' | 'sell' = o.side === 'long' ? 'buy' : 'sell'
            pin(o.entryTime, o.entry, entryKind)
            if (o.closed && o.exit != null) pin(o.exitTime, o.exit, entryKind === 'buy' ? 'sell' : 'buy')
          })
        },
      }),
    }

    /* Trading levels belong to the plot, not to the native price-scale canvas.
     * Keeping them here preserves a clean numeric scale and also gives us room
     * to separate labels when several prices sit almost on top of each other. */
    const levelBadges = {
      zOrder: () => 'top' as const,
      renderer: () => ({
        draw: (target: DrawTarget) => {
          target.useMediaCoordinateSpace((scope) => {
            const ctx = scope.context
            const w = scope.mediaSize.width
            const h = scope.mediaSize.height
            const ph = 20
            const half = ph / 2
            const gap = 4
            const edgeGap = 8
            const topLimit = Math.min(h - half - 2, 48)
            const bottomLimit = h - half - 8

            ctx.font = '600 9.5px ui-monospace, SFMono-Regular, Menlo, monospace'
            ctx.textBaseline = 'middle'
            ctx.textAlign = 'left'

            const placed: Array<{ level: AxisLevel; anchorY: number; y: number }> = []
            for (const level of o.levels) {
              const coordinate = p.series.priceToCoordinate(level.price)
              if (coordinate == null) continue
              const anchorY = Number(coordinate)
              placed.push({ level, anchorY, y: Math.max(topLimit, Math.min(bottomLimit, anchorY)) })
            }
            placed.sort((a, b) => a.anchorY - b.anchorY)

            for (let i = 1; i < placed.length; i += 1) {
              placed[i].y = Math.max(placed[i].y, placed[i - 1].y + ph + gap)
            }
            if (placed.length > 0) {
              const overflow = placed[placed.length - 1].y - bottomLimit
              if (overflow > 0) {
                for (const item of placed) item.y -= overflow
              }
              for (let i = placed.length - 2; i >= 0; i -= 1) {
                placed[i].y = Math.min(placed[i].y, placed[i + 1].y - ph - gap)
              }
            }

            for (const item of placed) {
              const { level, anchorY, y } = item
              const tone = level.tone === 'up'
                ? o.colors.up
                : level.tone === 'down'
                  ? o.colors.down
                  : o.colors.ink50
              const tw = Math.ceil(ctx.measureText(level.text).width)
              const pw = Math.min(Math.max(68, tw + 16), Math.max(68, w - edgeGap * 2))
              const x0 = Math.max(edgeGap, w - pw - edgeGap)
              const y0 = y - half

              if (Math.abs(y - anchorY) > 1) {
                ctx.beginPath()
                ctx.moveTo(w - 3, anchorY)
                ctx.lineTo(w - 3, y)
                ctx.lineTo(x0 + pw, y)
                ctx.lineWidth = 1
                ctx.strokeStyle = hexA(tone, 0.42)
                ctx.stroke()
              }

              ctx.beginPath()
              if (typeof ctx.roundRect === 'function') ctx.roundRect(x0, y0, pw, ph, ph / 2)
              else ctx.rect(x0, y0, pw, ph)
              if (level.tone === 'last') {
                ctx.fillStyle = o.colors.ink50
                ctx.fill()
                ctx.fillStyle = o.colors.surface
              } else {
                /* Mask the native horizontal price line before adding the
                 * tonal layer. Without this opaque base the line visually
                 * strikes through the label text. */
                ctx.fillStyle = o.colors.surface
                ctx.fill()
                ctx.fillStyle = hexA(tone, 0.14)
                ctx.fill()
                ctx.lineWidth = 1
                ctx.strokeStyle = hexA(tone, 0.5)
                ctx.stroke()
                ctx.fillStyle = tone
              }
              ctx.fillText(level.text, x0 + 8, y + 0.5)
            }
          })
        },
      }),
    }

    return [zones, pins, levelBadges]
  }
}

type Status = 'loading' | 'schematic' | 'needTimes' | 'empty'

export default function TradeChart({
  trade,
  timezone = 'UTC',
  heightClass = 'h-[440px] sm:h-[560px] lg:h-[680px]',
  bare = false,
}: {
  trade: ComputedTrade
  timezone?: string
  heightClass?: string
  bare?: boolean
}) {
  const { t } = useT()
  const { theme } = useTheme()
  const containerRef = useRef<HTMLDivElement>(null)
  const refocusRef = useRef<(() => void) | null>(null)
  const entryWall = wallEpochSec(trade.date, trade.entryTime)
  let exitWall = wallEpochSec(trade.exitDate || trade.date, trade.exitTime)
  if (entryWall != null && exitWall != null && exitWall < entryWall) exitWall += 86400
  const entryRealTs = entryWall == null ? null : wallToUtcSec(entryWall, timezone)
  const exitRealTs = exitWall == null ? null : wallToUtcSec(exitWall, timezone)
  const timing = entryWall == null || exitWall == null || entryRealTs == null || exitRealTs == null
    ? null
    : { entryWall, exitWall, entryRealTs, exitRealTs }
  const statusKey = [trade.id, trade.symbol, trade.entryTime, trade.exitTime, timezone, theme].join(':')
  const [statusState, setStatusState] = useState<{ key: string; value: Status }>({
    key: statusKey,
    value: 'loading',
  })
  const forcedStatus: Status | null = timing ? null : 'needTimes'
  const status = forcedStatus ?? (statusState.key === statusKey ? statusState.value : 'loading')
  const commitStatus = (value: Status) => setStatusState({ key: statusKey, value })

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    if (!timing) return
    /* Re-entering (mount or timeframe switch): the keyed status reads as
     * loading until this chart instance reports its actual data source. */
    el.style.animation = 'none'
    const COLORS = themeColors()

    const decimalsOf = (v: number | null | undefined) => {
      if (v == null || !Number.isFinite(v) || v === 0) return 0
      const [mantissa, expStr] = Math.abs(v).toExponential().split('e')
      const frac = (mantissa.split('.')[1] || '').length
      return Math.max(0, frac - parseInt(expStr, 10))
    }
    const pricePrecision = Math.min(
      6,
      Math.max(
        2,
        decimalsOf(trade.entry),
        decimalsOf(trade.exit),
        decimalsOf(trade.stop),
        decimalsOf(trade.takeProfit),
      ),
    )
    const priceFmt = {
      type: 'price' as const,
      precision: pricePrecision,
      minMove: Math.pow(10, -pricePrecision),
    }

    const { entryWall, entryRealTs, exitRealTs } = timing
    const displayOffsetSec = entryWall - entryRealTs
    const entryTs = entryWall as UTCTimestamp
    const exitTs = (exitRealTs + displayOffsetSec) as UTCTimestamp

    const duration = Math.max(exitTs - entryTs, 0)
    const pad = Math.max(duration * 0.5, 1800)
    let start = entryTs - pad
    let end = exitTs + pad
    const MIN_WINDOW = 2 * 3600
    if (end - start < MIN_WINDOW) {
      const mid = (start + end) / 2
      start = Math.round(mid - MIN_WINDOW / 2)
      end = Math.round(mid + MIN_WINDOW / 2)
    }

    let disposed = false
    const chart: IChartApi = createChart(el, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: COLORS.ink300,
        fontFamily: "'JetBrains Mono', ui-monospace, 'SFMono-Regular', Menlo, monospace",
        fontSize: 11,
      },
      // the dot matrix of .chart-surface plays the grid's role
      grid: {
        vertLines: { visible: false },
        horzLines: { visible: false },
      },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor: COLORS.border, scaleMargins: { top: 0.06, bottom: 0.06 }, minimumWidth: 76 },
      timeScale: { borderColor: COLORS.border, timeVisible: true, secondsVisible: false },
    })

    const reveal = () => {
      el.style.animation = 'none'
      void el.offsetWidth
      el.style.animation = 'chart-reveal 750ms cubic-bezier(0.22, 1, 0.36, 1) both'
    }

    /* The lines stay in the pane; their rectangular axis labels are replaced
     * by compact overlay labels inside the plot (label + price + R-multiple). */
    const risk = trade.entry != null && trade.stop != null ? Math.abs(trade.entry - trade.stop) : null
    const rOf = (price: number | null | undefined): number | null => {
      if (price == null || risk == null || !(risk > 0) || trade.entry == null) return null
      return ((price - trade.entry) * (trade.side === 'long' ? 1 : -1)) / risk
    }
    const fmtP = (v: number) => v.toFixed(pricePrecision)
    const rShort = (price: number | null | undefined): string => {
      const r = rOf(price)
      return r == null ? '' : ` ${r >= 0 ? '+' : '−'}${Math.abs(r).toFixed(1)}R`
    }

    const addLevels = (series: ISeriesApi<'Candlestick'> | ISeriesApi<'Line'>) => {
      if (trade.entry != null)
        series.createPriceLine({ price: trade.entry, color: COLORS.ink50, lineWidth: 1, lineStyle: LineStyle.Solid, axisLabelVisible: false, title: '' })
      if (trade.stop != null)
        series.createPriceLine({ price: trade.stop, color: COLORS.down, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: '' })
      if (trade.takeProfit != null)
        series.createPriceLine({ price: trade.takeProfit, color: COLORS.up, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: '' })
      if (trade.exit != null)
        series.createPriceLine({ price: trade.exit, color: COLORS.ink50, lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: false, title: '' })
    }

    const axisLevels: AxisLevel[] = []
    if (trade.entry != null)
      axisLevels.push({ price: trade.entry, text: `${t('wtchart.entry').toUpperCase()} ${fmtP(trade.entry)}`, tone: 'ink' })
    if (trade.stop != null)
      axisLevels.push({ price: trade.stop, text: `${t('wtchart.sl').toUpperCase()} ${fmtP(trade.stop)}${risk ? ' −1R' : ''}`, tone: 'down' })
    if (trade.takeProfit != null)
      axisLevels.push({ price: trade.takeProfit, text: `${t('wtchart.tp').toUpperCase()} ${fmtP(trade.takeProfit)}${rShort(trade.takeProfit)}`, tone: 'up' })
    if (trade.exit != null)
      axisLevels.push({ price: trade.exit, text: `${t('wtchart.exit').toUpperCase()} ${fmtP(trade.exit)}${rShort(trade.exit)}`, tone: 'ink' })

    /* timeToCoordinate() resolves only times that exist as bars, so the pin
     * anchors must snap to actual candle times. */
    const overlayFor = (entryAt: UTCTimestamp, exitAt: UTCTimestamp, levels: AxisLevel[]) =>
      new TradeOverlay({
        side: trade.side,
        closed: trade.status === 'closed',
        entry: trade.entry,
        exit: trade.exit,
        stop: trade.stop,
        takeProfit: trade.takeProfit,
        entryTime: entryAt,
        exitTime: exitAt,
        levels,
        colors: COLORS,
      })

    const drawSchematic = () => {
      if (disposed) return
      if (trade.entry == null) {
        chart.remove()
        commitStatus('empty')
        return
      }
      const series = chart.addLineSeries({
        color: trade.side === 'long' ? COLORS.up : COLORS.down,
        lineWidth: 2,
        priceFormat: priceFmt,
        lastValueVisible: false,
        priceLineVisible: false,
      })
      const t1 = exitTs > entryTs ? exitTs : ((entryTs + 3600) as UTCTimestamp)
      series.setData([
        { time: entryTs, value: trade.entry },
        { time: t1, value: trade.exit ?? trade.entry },
      ])
      addLevels(series)
      series.attachPrimitive(overlayFor(entryTs, t1, axisLevels))
      const doFocus = () => chart.timeScale().fitContent()
      doFocus()
      refocusRef.current = doFocus
      commitStatus('schematic')
      reveal()
    }

    drawSchematic()

    return () => {
      refocusRef.current = null
      try {
        chart.remove()
      } catch {
        // chart already disposed
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trade.id, trade.symbol, trade.entry, trade.exit, trade.stop, trade.takeProfit, trade.entryTime, trade.exitTime, trade.exitDate, trade.side, trade.status, trade.date, timezone, theme])

  return (
    <div className="relative">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex items-baseline gap-2.5">
          <span className="text-[15px] font-semibold tracking-tight text-ink-50">{trade.symbol}</span>
          <span className={['inline-flex items-center gap-1 text-[12.5px] font-medium', trade.side === 'long' ? 'text-up' : 'text-down'].join(' ')}>
            {trade.side === 'long' ? <ArrowUpRight size={14} strokeWidth={2} /> : <ArrowDownRight size={14} strokeWidth={2} />}
            {trade.side === 'long' ? t('td.long') : t('td.short')}
          </span>
        </div>
        {(status === 'schematic') && (
          <button
            type="button"
            onClick={() => refocusRef.current?.()}
            title={t('wtchart.refocus')}
            aria-label={t('wtchart.refocus')}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink-300 transition-colors hover:bg-[rgb(var(--overlay)/0.05)] hover:text-ink-50"
          >
            <Maximize2 size={13} strokeWidth={1.9} />
          </button>
        )}
      </div>

      {status === 'needTimes' ? (
        <div className={`flex ${heightClass} flex-col items-center justify-center gap-2 px-6 text-center ${bare ? 'border-y border-[var(--color-border)] bg-transparent' : 'rounded-xl border border-dashed border-accent/30 bg-accent/[0.04]'}`}>
          <span className="text-[13px] font-medium text-accent">{t('wtchart.needTimesTitle')}</span>
          <span className="max-w-sm text-[12px] leading-relaxed text-ink-100">
            {t('wtchart.needTimesDesc')}
          </span>
        </div>
      ) : status === 'empty' ? (
        <div className={`flex ${heightClass} flex-col items-center justify-center gap-2 text-center text-ink-100 ${bare ? 'border-y border-[var(--color-border)] bg-transparent' : 'rounded-xl border border-dashed border-[rgb(var(--overlay)/0.10)] bg-[rgb(var(--overlay)/0.01)]'}`}>
          <span className="text-[12.5px]">{t('wtchart.emptyPrice')}</span>
        </div>
      ) : (
        <>
          <div className="relative">
            <div
              ref={containerRef}
              className={`${heightClass} chart-surface w-full overflow-hidden ${bare ? 'rounded-none border-y border-[var(--color-border)]' : 'rounded-xl border border-[rgb(var(--overlay)/0.06)]'}`}
            />

            {status === 'loading' && (
              <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-4">
                {/* candle-skeleton loader: a quiet row of breathing bars */}
                <div className="flex items-center gap-[5px]">
                  {[22, 34, 26, 40, 30, 36, 24].map((hh, i) => (
                    <span
                      key={i}
                      className="w-[3px] rounded-[1px] bg-ink-300"
                      style={{
                        height: hh,
                        animation: 'chart-candle 1.15s ease-in-out infinite',
                        animationDelay: `${i * 110}ms`,
                      }}
                    />
                  ))}
                </div>
                <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-ink-100">
                  {t('wtchart.loading')}
                </span>
              </div>
            )}
          </div>
          {(status === 'schematic') && (
            <p className="mt-2 text-[11px] text-ink-100">
              {t('wtchart.schematicNote')} · TradingView Lightweight Charts™
            </p>
          )}
        </>
      )}
    </div>
  )
}
