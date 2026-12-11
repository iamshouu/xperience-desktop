import { useEffect, useMemo, useRef } from 'react'
import * as echarts from 'echarts/core'
import { BarChart, HeatmapChart, LineChart, ScatterChart } from 'echarts/charts'
import {
  DataZoomComponent,
  GridComponent,
  MarkLineComponent,
  MarkPointComponent,
  TooltipComponent,
  VisualMapComponent,
} from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import type { EChartsOption } from 'echarts'
import {
  axisCommon,
  crosshair,
  tooltipCommon,
  useChartPalette,
  withAlpha,
  CHART_FONT,
} from './echartsTheme'
import type { ChartPalette } from './echartsTheme'
import type { RBucket } from '../../hooks/useBacktests'
import { useT } from '../../hooks/useT'
import { localeOf } from '../../lib/i18n'

/* Only the pieces we actually draw are registered — a full `import 'echarts'`
 * pulls ~1 MB of chart types we never use. */
echarts.use([
  LineChart,
  BarChart,
  HeatmapChart,
  ScatterChart,
  GridComponent,
  TooltipComponent,
  MarkLineComponent,
  MarkPointComponent,
  DataZoomComponent,
  VisualMapComponent,
  CanvasRenderer,
])

/* Minimal ECharts ↔ React binding.
 *
 * Deliberately NOT `echarts-for-react`: that wrapper spins up a throwaway
 * instance and waits for its `finished` event before creating the real one,
 * but an instance with no option never fires `finished` on ECharts 6 — the
 * promise never settles and the chart renders an empty div. Owning the
 * ~20 lines is simpler than working around it. */
function Chart({ option, height }: { option: EChartsOption; height: number }) {
  const host = useRef<HTMLDivElement>(null)
  const chart = useRef<echarts.ECharts | null>(null)

  useEffect(() => {
    const el = host.current
    if (!el) return
    const inst = echarts.init(el, undefined, { renderer: 'canvas' })
    chart.current = inst
    /* The report lives in a fluid column, so track the box rather than window
     * resizes — a sidebar toggle changes width without a window event.
     * Schedule outside the observer callback so ECharts' own canvas resize
     * cannot feed another synchronous ResizeObserver notification. */
    let resizeFrame = 0
    let lastWidth = 0
    let lastHeight = 0
    const ro = new ResizeObserver(([entry]) => {
      const width = Math.round(entry.contentRect.width)
      const nextHeight = Math.round(entry.contentRect.height)
      if (width === lastWidth && nextHeight === lastHeight) return
      lastWidth = width
      lastHeight = nextHeight
      cancelAnimationFrame(resizeFrame)
      resizeFrame = requestAnimationFrame(() => inst.resize())
    })
    ro.observe(el)
    return () => {
      cancelAnimationFrame(resizeFrame)
      ro.disconnect()
      inst.dispose()
      chart.current = null
    }
  }, [])

  /* `true` = notMerge: palette and data swaps replace the option outright,
   * so stale series can't linger after a theme or unit change. */
  useEffect(() => {
    chart.current?.setOption(option, { notMerge: true, lazyUpdate: true })
  }, [option])

  return <div ref={host} style={{ height, width: '100%' }} />
}

interface DrawdownWindow {
  peakIndex: number
  troughIndex: number
}

function maxDrawdownWindow(points: number[]): DrawdownWindow | null {
  if (points.length < 2) return null
  let peakValue = points[0]
  let peakIndex = 0
  let maxAmount = 0
  let best: DrawdownWindow | null = null

  for (let i = 1; i < points.length; i++) {
    if (points[i] > peakValue) {
      peakValue = points[i]
      peakIndex = i
    }
    const amount = peakValue - points[i]
    if (amount > maxAmount) {
      maxAmount = amount
      best = { peakIndex, troughIndex: i }
    }
  }

  return best
}

export function EquityChart({
  points,
  format,
  formatAxis,
  /* Full-bleed width needs real height or the curve flattens into a stripe —
   * this lands near 2.5:1 on a desktop column. */
  height = 360,
}: {
  points: number[]
  format: (n: number) => string
  formatAxis: (n: number) => string
  height?: number
}) {
  const p = useChartPalette()

  const option = useMemo<EChartsOption>(() => {
    const last = points.length ? points[points.length - 1] : 0
    /* Equity is drawn in the brand blue, not win/loss green-red: the curve is
     * the account's path, and the up/down semantics are already carried by the
     * peak / drawdown marks. */
    const color = p.accent
    /* Vertices get a visible dot, the way ECharts' own line demo reads. Past a
     * few dozen trades they'd merge into a bead chain, so drop them. */
    const showDots = points.length <= 60

    const drawdown = maxDrawdownWindow(points)
    const showZoom = points.length > 25
    /* Keep a stable ~12% future runway on long histories too; three fixed
     * slots would become visually negligible after a few dozen trades. */
    const leadingSlots = Math.max(1, Math.ceil(points.length * 0.03))
    const trailingSlots = Math.max(3, Math.ceil(points.length * 0.12))
    const categories = [
      ...Array.from({ length: leadingSlots }, () => ''),
      ...points.map((_, i) => (i === 0 ? 'start' : `#${i}`)),
      ...Array.from({ length: trailingSlots }, () => ''),
    ]
    /* The line owns only real observations. Empty categories on both sides
     * create a visual runway while Y split-lines continue across the field. */
    const equityData: (number | null)[] = [
      ...Array.from({ length: leadingSlots }, () => null),
      ...points,
    ]
    const drawdownData: (number | null)[] = [
      ...Array.from({ length: leadingSlots }, () => null),
      ...points.map((value, i) =>
        drawdown && i >= drawdown.peakIndex && i <= drawdown.troughIndex ? value : null,
      ),
    ]
    const axisIndex = (pointIndex: number) => pointIndex + leadingSlots

    return {
      animationDuration: 620,
      animationEasing: 'cubicOut',
      grid: {
        /* Headroom so the peak marker and the end label never clip. */
        top: 24,
        right: 12,
        bottom: showZoom ? 50 : 24,
        left: 8,
        containLabel: true,
      },
      tooltip: {
        trigger: 'axis',
        ...tooltipCommon(p),
        axisPointer: crosshair(p, formatAxis),
        formatter: (params: unknown) => {
          const arr = params as { dataIndex: number; value: number }[]
          if (!arr?.length) return ''
          const i = arr[0].dataIndex - leadingSlots
          if (i < 0 || i >= points.length) return ''
          const v = points[i]
          const delta = i > 0 ? v - points[i - 1] : 0
          const tone = v > 0 ? p.up : v < 0 ? p.down : p.ink200
          const dTone = delta > 0 ? p.up : delta < 0 ? p.down : p.ink200
          const head = i === 0 ? 'Start' : `Trade #${i}`
          return `
            <div style="font:500 10px/1.2 ${CHART_FONT};letter-spacing:.12em;text-transform:uppercase;color:${p.ink200}">${head}</div>
            <div style="margin-top:5px;font:600 17px/1 ${CHART_FONT};color:${tone}">${format(v)}</div>
            ${i > 0 ? `<div style="margin-top:5px;font:400 11px/1 ${CHART_FONT};color:${dTone}">Î” ${format(delta)}</div>` : ''}
          `
        },
      },
      xAxis: {
        type: 'category',
        data: categories,
        boundaryGap: false,
        ...axisCommon(p),
        axisLine: { show: false },
        axisTick: { show: false },
        splitLine: { show: false },
        axisLabel: {
          color: p.ink100,
          fontFamily: CHART_FONT,
          fontSize: 11,
          margin: 10,
          hideOverlap: true,
        },
      },
      yAxis: {
        type: 'value',
        /* No `scale`, plus explicit padding above and below: the series floats
         * inside the field with breathing room instead of stretching edge to
         * edge (the look of ECharts' own line demo). */
        boundaryGap: ['14%', '20%'],
        ...axisCommon(p),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          color: p.ink100,
          fontFamily: CHART_FONT,
          fontSize: 11,
          margin: 14,
          formatter: (v: number) => formatAxis(v),
        },
      },
      dataZoom: showZoom
        ? [
            { type: 'inside', throttle: 50 },
            {
              type: 'slider',
              height: 18,
              bottom: 8,
              borderColor: 'transparent',
              backgroundColor: p.surfaceSoft,
              fillerColor: withAlpha(color, 0.1),
              handleStyle: { color: p.ink300, borderColor: 'transparent' },
              moveHandleStyle: { color: p.ink300 },
              dataBackground: {
                lineStyle: { color: withAlpha(color, 0.5), width: 1 },
                areaStyle: { color: withAlpha(color, 0.12) },
              },
              selectedDataBackground: {
                lineStyle: { color, width: 1 },
                areaStyle: { color: withAlpha(color, 0.2) },
              },
              textStyle: { color: p.ink300, fontFamily: CHART_FONT, fontSize: 9.5 },
              brushSelect: false,
            },
          ]
        : undefined,
      series: [
        ...(drawdown
          ? [
              {
                name: 'Max drawdown',
                type: 'line' as const,
                data: drawdownData,
                smooth: 0.14,
                connectNulls: false,
                showSymbol: false,
                silent: true,
                lineStyle: { opacity: 0 },
                areaStyle: {
                  origin: 'start' as const,
                  color: withAlpha(p.down, p.isLight ? 0.2 : 0.16),
                },
                emphasis: { disabled: true },
                z: 2,
              },
            ]
          : []),
        {
          name: 'Equity',
          type: 'line',
          data: equityData,
          smooth: 0.14,
          symbol: 'circle',
          symbolSize: showDots ? 5 : 0,
          showSymbol: showDots,
          itemStyle: { color, borderColor: p.bg, borderWidth: 1.5 },
          lineStyle: { width: 2.25, color },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: withAlpha(color, p.isLight ? 0.18 : 0.16) },
              { offset: 0.72, color: withAlpha(color, 0.035) },
              { offset: 1, color: withAlpha(color, 0) },
            ]),
          },
          emphasis: {
            focus: 'series',
            scale: 1.4,
            itemStyle: { color, borderColor: p.bg, borderWidth: 2 },
          },
          /* The number the eye looks for first, pinned to the curve's end. */
          endLabel: {
            show: true,
            color: p.ink50,
            backgroundColor: p.bg,
            borderColor: p.gridStrong,
            borderWidth: 1,
            padding: [3, 6],
            borderRadius: 4,
            fontFamily: CHART_FONT,
            fontSize: 11,
            fontWeight: 600,
            formatter: () => format(last),
            distance: 6,
          },
          markLine: {
            silent: true,
            symbol: 'none',
            label: { show: false },
            lineStyle: { color: p.gridStrong, width: 1, type: 'dashed' },
            data: [{ yAxis: 0 }],
          },
          markPoint:
            drawdown
              ? {
                  symbol: 'rect',
                  symbolSize: 7,
                  label: { show: false },
                  data: [
                    {
                      name: 'peak',
                      xAxis: axisIndex(drawdown.peakIndex),
                      yAxis: points[drawdown.peakIndex],
                      itemStyle: { color: p.up, borderColor: p.bg, borderWidth: 1.5 },
                    },
                    {
                      name: 'trough',
                      xAxis: axisIndex(drawdown.troughIndex),
                      yAxis: points[drawdown.troughIndex],
                      itemStyle: { color: p.down, borderColor: p.bg, borderWidth: 1.5 },
                    },
                  ],
                }
              : undefined,
          z: 3,
        },
      ],
    }
  }, [points, p, format, formatAxis])

  return <Chart option={option} height={height} />
}

/* ─── R distribution ────────────────────────────────────────────────────
 * Outcome histogram. Bars carry the win/loss tint as a vertical gradient and
 * label their own count, so the shape reads without hovering. */

export function RDistributionChart({
  buckets,
  height = 230,
}: {
  buckets: RBucket[]
  height?: number
}) {
  const { t } = useT()
  const p = useChartPalette()

  const option = useMemo<EChartsOption>(() => {
    const total = buckets.reduce((s, b) => s + b.count, 0)
    const toneOfBucket = (t: RBucket['tone']) => (t === 'up' ? p.up : t === 'down' ? p.down : p.ink300)
    const bucketLabels = [
      t('bt.report.distribution.neg2OrLower'),
      t('bt.report.distribution.neg2ToNeg1'),
      t('bt.report.distribution.neg1ToZero'),
      t('bt.report.distribution.breakeven'),
      t('bt.report.distribution.zeroTo1'),
      t('bt.report.distribution.oneTo2'),
      t('bt.report.distribution.twoTo3'),
      t('bt.report.distribution.threeOrHigher'),
    ]
    return {
      animationDuration: 560,
      animationEasing: 'cubicOut',
      grid: { top: 26, right: 12, bottom: 10, left: 6, containLabel: true },
      tooltip: {
        trigger: 'item',
        ...tooltipCommon(p),
        formatter: (params: unknown) => {
          const d = params as { dataIndex: number }
          const b = buckets[d.dataIndex]
          const pct = total > 0 ? Math.round((b.count / total) * 100) : 0
          const range = bucketLabels[d.dataIndex]?.replaceAll('\n', ' ') ?? b.label
          return `
            <div style="font:500 10px/1.2 ${CHART_FONT};letter-spacing:.12em;text-transform:uppercase;color:${p.ink200}">${range}</div>
            <div style="margin-top:5px;font:600 17px/1 ${CHART_FONT};color:${toneOfBucket(b.tone)}">${b.count} ${t(b.count === 1 ? 'bt.report.trade' : 'bt.report.trades')}</div>
            <div style="margin-top:5px;font:400 11px/1 ${CHART_FONT};color:${p.ink200}">${pct}% ${t('bt.report.ofSample')}</div>
          `
        },
      },
      xAxis: {
        type: 'category',
        data: bucketLabels,
        ...axisCommon(p),
        axisLabel: {
          color: p.ink100,
          fontFamily: CHART_FONT,
          fontSize: 10.5,
          lineHeight: 14,
          margin: 10,
          interval: 0,
          hideOverlap: true,
        },
      },
      yAxis: { type: 'value', ...axisCommon(p), axisLabel: { show: false }, minInterval: 1 },
      series: [
        {
          type: 'bar',
          data: buckets.map((b) => ({
            value: b.count,
            itemStyle: {
              color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                { offset: 0, color: withAlpha(toneOfBucket(b.tone), 0.78) },
                { offset: 1, color: withAlpha(toneOfBucket(b.tone), 0.28) },
              ]),
              borderColor: toneOfBucket(b.tone),
              borderWidth: 1,
              borderRadius: [4, 4, 1, 1],
            },
          })),
          barMaxWidth: 46,
          label: {
            show: true,
            position: 'top',
            color: p.ink100,
            fontFamily: CHART_FONT,
            fontSize: 11.5,
            fontWeight: 600,
            formatter: (d: { value?: unknown }) => { const n = Number(d.value); return n > 0 ? String(n) : '' },
          },
          emphasis: { itemStyle: { opacity: 0.85 } },
        },
      ],
    }
  }, [buckets, p, t])

  return <Chart option={option} height={height} />
}

/* Setup matrix: a fixed-size field rather than one row per setup. X is win rate,
 * Y is expectancy per trade, bubble area is the sample, and colour is the net
 * result. This shows payoff quality, probability, and confidence at once. */
export interface SetupDatum {
  setup: string
  count: number
  wins: number
  losses: number
  sum: number
  expectancy: number
  profitFactor: number
}

interface SetupCluster {
  members: SetupDatum[]
  winRate: number
  expectancy: number
  count: number
  sum: number
}

export function SetupsChart({
  rows,
  format,
  formatAxis,
  height = 360,
  palette,
}: {
  rows: SetupDatum[]
  format: (n: number) => string
  formatAxis: (n: number) => string
  height?: number
  /** Optional local semantic colours for embedded dashboard usage. */
  palette?: Pick<ChartPalette, 'up' | 'down' | 'accent'>
}) {
  const { t } = useT()
  const rootPalette = useChartPalette()
  const p = useMemo(
    () => palette ? { ...rootPalette, ...palette } : rootPalette,
    [rootPalette, palette],
  )

  const option = useMemo<EChartsOption>(() => {
    const winRateOf = (r: SetupDatum) =>
      r.wins + r.losses > 0 ? (r.wins / (r.wins + r.losses)) * 100 : 0
    const grouped = new Map<string, SetupCluster>()
    for (const row of rows) {
      const winRate = winRateOf(row)
      const key = `${winRate.toFixed(6)}:${row.expectancy.toFixed(6)}`
      const cluster = grouped.get(key)
      if (cluster) {
        cluster.members.push(row)
        cluster.count += row.count
        cluster.sum += row.sum
      } else {
        grouped.set(key, {
          members: [row],
          winRate,
          expectancy: row.expectancy,
          count: row.count,
          sum: row.sum,
        })
      }
    }
    const clusters = [...grouped.values()]
    const maxSample = Math.max(1, ...clusters.map((cluster) => cluster.count))
    const showLabels = clusters.length <= 12
    const symbolSizeOf = (count: number) => 14 + Math.sqrt(count / maxSample) * 30
    const escapeHtml = (value: string) => value.replace(
      /[&<>"']/g,
      (character) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[character] ?? character,
    )
    const setupTooltip = tooltipCommon(p)

    return {
      animationDuration: 620,
      animationEasing: 'cubicOut',
      grid: { top: 28, right: 24, bottom: 42, left: 68, containLabel: true },
      tooltip: {
        trigger: 'item',
        ...setupTooltip,
        renderMode: 'html',
        appendTo: 'body',
        confine: true,
        enterable: true,
        hideDelay: 140,
        extraCssText: `${setupTooltip.extraCssText};max-height:min(420px,calc(100vh - 32px));max-width:min(440px,calc(100vw - 32px));overflow-y:auto;overflow-x:hidden;overflow-wrap:anywhere;overscroll-behavior:contain;box-sizing:border-box;scrollbar-width:thin;z-index:2147483000`,
        formatter: (params: unknown) => {
          const d = params as { dataIndex: number }
          const cluster = clusters[d.dataIndex]
          if (!cluster) return ''
          if (cluster.members.length > 1) {
            const members = cluster.members.map((row) => {
              const tone = row.sum > 0 ? p.up : row.sum < 0 ? p.down : p.accent
              return `
                <div style="border-top:1px solid ${p.grid};padding-top:7px;margin-top:7px">
                  <div style="font:600 11.5px/1.25 ${CHART_FONT};color:${p.ink50}">${escapeHtml(row.setup)}</div>
                  <div style="display:flex;gap:12px;margin-top:4px;font:500 10.5px/1.25 ${CHART_FONT};color:${p.ink100}">
                    <span style="color:${tone}">${format(row.expectancy)}</span>
                    <span>${winRateOf(row).toFixed(0)}% ${t('bt.report.winRateShort')}</span>
                    <span>${row.count} ${t('bt.report.trades')}</span>
                  </div>
                </div>
              `
            }).join('')
            const tone = cluster.sum > 0 ? p.up : cluster.sum < 0 ? p.down : p.accent
            return `
              <div style="font:600 10px/1.2 ${CHART_FONT};letter-spacing:.1em;text-transform:uppercase;color:${p.ink200}">${t('bt.report.setup.matchingMetrics')} · ${cluster.members.length}</div>
              <div style="display:flex;gap:14px;margin-top:7px;font:600 12px/1.2 ${CHART_FONT};color:${p.ink50}">
                <span style="color:${tone}">${format(cluster.expectancy)}</span>
                <span>${cluster.winRate.toFixed(0)}% ${t('bt.report.winRateShort')}</span>
              </div>
              ${members}
            `
          }
          const r = cluster.members[0]
          const tone = r.sum > 0 ? p.up : r.sum < 0 ? p.down : p.accent
          const winRate = winRateOf(r).toFixed(0)
          const payoff = Number.isFinite(r.profitFactor) ? r.profitFactor.toFixed(2) : 'inf'
          return `
            <div style="font:600 13px/1.2 ${CHART_FONT};color:${p.ink50}">${escapeHtml(r.setup)}</div>
            <div style="margin-top:7px;font:600 19px/1 ${CHART_FONT};color:${tone}">${format(r.expectancy)} <span style="font-size:10px;font-weight:600;letter-spacing:.1em">${t('bt.report.expectancy').toUpperCase()}</span></div>
            <div style="display:grid;grid-template-columns:auto auto;gap:5px 16px;margin-top:10px;font:500 11px/1.25 ${CHART_FONT};color:${p.ink100}">
              <span>${t('bt.report.winRate')}</span><strong style="color:${p.ink50};text-align:right">${winRate}%</strong>
              <span>${t('bt.report.sample')}</span><strong style="color:${p.ink50};text-align:right">${r.count} ${t('bt.report.trades')}</strong>
              <span>${t('bt.report.profitFactor')}</span><strong style="color:${p.ink50};text-align:right">${payoff}</strong>
              <span>${t('bt.report.netResult')}</span><strong style="color:${tone};text-align:right">${format(r.sum)}</strong>
            </div>
            <div style="margin-top:9px;font:500 10.5px/1.3 ${CHART_FONT};color:${p.ink100}">${r.wins}${t('bt.report.winShort')} / ${r.count-r.wins-r.losses}${t('bt.report.beShort')} / ${r.losses}${t('bt.report.lossShort')}</div>
          `
        },
      },
      xAxis: {
        type: 'value',
        min: 0,
        max: 100,
        interval: 25,
        name: t('bt.report.winRate').toUpperCase(),
        nameLocation: 'middle',
        nameGap: 30,
        nameTextStyle: { color: p.ink100, fontFamily: CHART_FONT, fontSize: 10, fontWeight: 700 },
        ...axisCommon(p),
        axisLabel: { color: p.ink100, fontFamily: CHART_FONT, fontSize: 11, margin: 10, formatter: (v: number) => `${v}%` },
      },
      yAxis: {
        type: 'value',
        boundaryGap: ['12%', '12%'],
        name: t('bt.report.expectancyTrade').toUpperCase(),
        nameLocation: 'middle',
        nameGap: 48,
        nameRotate: 90,
        ...axisCommon(p),
        axisLabel: { color: p.ink100, fontFamily: CHART_FONT, fontSize: 11, margin: 12, formatter: (v: number) => formatAxis(v) },
      },
      series: [
        {
          type: 'scatter',
          data: clusters.map((cluster) => {
            const symbolSize = symbolSizeOf(cluster.count)
            const horizontalOffset = cluster.winRate <= 0
              ? symbolSize / 2 + 6
              : cluster.winRate >= 100
                ? -(symbolSize / 2 + 6)
                : 0
            return {
              value: [cluster.winRate, cluster.expectancy, cluster.count],
              symbolSize,
              symbolOffset: [horizontalOffset, 0],
              label: {
                position: cluster.winRate <= 0 ? 'right' : cluster.winRate >= 100 ? 'left' : 'top',
                distance: 8,
              },
              itemStyle: {
                color: cluster.sum > 0 ? p.up : cluster.sum < 0 ? p.down : p.accent,
                borderColor: p.bg,
                borderWidth: 2,
                opacity: 0.94,
              },
            }
          }),
          label: {
            show: showLabels,
            position: 'top',
            distance: 7,
            color: p.ink50,
            fontFamily: CHART_FONT,
            fontSize: 11,
            fontWeight: 600,
            formatter: (d: { dataIndex?: unknown }) => {
              const i = typeof d.dataIndex === 'number' ? d.dataIndex : -1
              const cluster = clusters[i]
              if (!cluster) return ''
              return cluster.members.length > 1
                ? `${t('bt.report.setup.group').toUpperCase()} · ${cluster.members.length}`
                : cluster.members[0].setup
            },
          },
          labelLayout: { hideOverlap: true },
          markLine: {
            silent: true,
            symbol: 'none',
            label: { show: false },
            lineStyle: { color: p.axisLine, width: 1, type: 'dashed' },
            data: [{ yAxis: 0 }],
          },
          emphasis: { itemStyle: { borderColor: p.ink50, borderWidth: 2 } },
        },
      ],
    }
  }, [rows, p, format, formatAxis, t])

  return <Chart option={option} height={height} />
}

/* Session edge: ranked net-result bars with outcome colouring only. Session
 * identity stays typographic; green and red remain reserved for P&L meaning. */
export interface SessionEdgeDatum {
  key: string
  label: string
  count: number
  wins: number
  losses: number
  winRate: number
  sum: number
  expectancy: number
  profitFactor: number
}

export function SessionEdgeChart({
  rows,
  format,
  formatAxis,
  height = 290,
  compact = false,
}: {
  rows: SessionEdgeDatum[]
  format: (n: number) => string
  formatAxis: (n: number) => string
  height?: number
  compact?: boolean
}) {
  const { t } = useT()
  const p = useChartPalette()

  const option = useMemo<EChartsOption>(() => {
    const rowByLabel = new Map(rows.map((row) => [row.label, row]))
    return {
      animationDuration: 620,
      animationEasing: 'cubicOut',
      grid: {
        top: compact ? 14 : 22,
        right: compact ? 14 : 112,
        bottom: compact ? 18 : 24,
        left: compact ? 2 : 8,
        containLabel: true,
      },
      tooltip: {
        trigger: 'item',
        ...tooltipCommon(p),
        formatter: (params: unknown) => {
          const d = params as { dataIndex: number }
          const row = rows[d.dataIndex]
          if (!row) return ''
          const tone = row.sum > 0 ? p.up : row.sum < 0 ? p.down : p.accent
          const profitFactor = Number.isFinite(row.profitFactor) ? row.profitFactor.toFixed(2) : 'inf'
          return `
            <div style="font:700 13px/1.2 ${CHART_FONT};color:${p.ink50}">${row.label}</div>
            <div style="margin-top:7px;font:700 19px/1 ${CHART_FONT};color:${tone}">${format(row.sum)}</div>
            <div style="display:grid;grid-template-columns:auto auto;gap:5px 18px;margin-top:10px;font:500 11px/1.25 ${CHART_FONT};color:${p.ink100}">
              <span>${t('bt.report.expectancyTrade')}</span><strong style="color:${p.ink50};text-align:right">${format(row.expectancy)}</strong>
              <span>${t('bt.report.winRate')}</span><strong style="color:${p.ink50};text-align:right">${row.winRate}%</strong>
              <span>${t('bt.report.profitFactor')}</span><strong style="color:${p.ink50};text-align:right">${profitFactor}</strong>
              <span>${t('bt.report.sample')}</span><strong style="color:${p.ink50};text-align:right">${row.count} ${t('bt.report.trades')}</strong>
            </div>
            <div style="margin-top:9px;font:600 10.5px/1.3 ${CHART_FONT};color:${p.ink100}">${row.wins}${t('bt.report.winShort')} / ${row.count-row.wins-row.losses}${t('bt.report.beShort')} / ${row.losses}${t('bt.report.lossShort')}</div>
          `
        },
      },
      xAxis: {
        type: 'value',
        boundaryGap: compact ? ['4%', '12%'] : [0, 0],
        ...axisCommon(p),
        axisLabel: {
          color: p.ink100,
          fontFamily: CHART_FONT,
          fontSize: 10.5,
          margin: 10,
          formatter: (value: number) => formatAxis(value),
        },
      },
      yAxis: {
        type: 'category',
        inverse: true,
        data: rows.map((row) => row.label),
        ...axisCommon(p),
        splitLine: { show: false },
        axisLabel: {
          margin: compact ? 9 : 13,
          fontFamily: CHART_FONT,
          formatter: (label: string) => {
            const row = rowByLabel.get(label)
            if (!row) return label
            return `{name|${label}}\n{sample|${row.count} ${t('bt.report.trades')}} {separator|/} {rate|${row.winRate}% ${t('bt.report.winRateShort')}}`
          },
          rich: {
            name: { color: p.ink50, fontSize: 12.5, fontWeight: 700, fontFamily: CHART_FONT, align: 'right' },
            sample: { color: p.ink50, fontSize: 11, fontWeight: 650, fontFamily: CHART_FONT, align: 'right', padding: [4, 0, 0, 0] },
            separator: { color: p.ink100, fontSize: 10.5, fontWeight: 600, fontFamily: CHART_FONT, padding: [4, 2, 0, 2] },
            rate: { color: p.accent, fontSize: 11, fontWeight: 750, fontFamily: CHART_FONT, padding: [4, 0, 0, 0] },
          },
        },
      },
      series: [
        {
          type: 'bar',
          data: rows.map((row) => {
            const tone = row.sum > 0 ? p.up : row.sum < 0 ? p.down : p.accent
            return {
              value: row.sum,
              itemStyle: {
                color: new echarts.graphic.LinearGradient(0, 0, 1, 0, [
                  { offset: 0, color: withAlpha(tone, 0.28) },
                  { offset: 1, color: withAlpha(tone, 0.88) },
                ]),
                borderColor: tone,
                borderWidth: 1,
                borderRadius: 3,
              },
              label: { position: row.sum >= 0 ? 'right' : 'insideLeft', color: row.sum >= 0 ? tone : p.ink50 },
            }
          }),
          barMaxWidth: compact ? 30 : 26,
          label: {
            show: true,
            distance: compact ? 6 : 8,
            fontFamily: CHART_FONT,
            fontSize: 12,
            fontWeight: 700,
            formatter: (d: { dataIndex?: unknown }) => {
              const index = typeof d.dataIndex === 'number' ? d.dataIndex : -1
              return rows[index] ? format(rows[index].sum) : ''
            },
          },
          markLine: {
            silent: true,
            symbol: 'none',
            label: { show: false },
            lineStyle: { color: p.axisLine, width: 1 },
            data: [{ xAxis: 0 }],
          },
          emphasis: { itemStyle: { opacity: 0.82 } },
        },
      ],
    }
  }, [rows, p, format, formatAxis, t, compact])

  return <Chart option={option} height={height} />
}

export interface WeekdayEdgeDay {
  date: string
  count: number
  wins: number
  losses: number
  sum: number
  cumulative: number
}

export interface WeekdayEdgeDatum extends SessionEdgeDatum {
  days: WeekdayEdgeDay[]
}

const WEEKDAY_OFFSET: Record<string, number> = {
  mon: 0,
  tue: 1,
  wed: 2,
  thu: 3,
  fri: 4,
  sat: 5,
  sun: 6,
}

function weekdayDateKey(date: Date) {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function weekdayMondayOf(dateKey: string) {
  const date = new Date(`${dateKey}T12:00:00`)
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7))
  return date
}

export function WeekdayEdgeChart({
  rows,
  format,
  height = 310,
}: {
  rows: WeekdayEdgeDatum[]
  format: (n: number) => string
  height?: number
}) {
  const { t, lang } = useT()
  const p = useChartPalette()

  const option = useMemo<EChartsOption>(() => {
    const allDays = rows.flatMap((row) => row.days)
    if (allDays.length === 0) return {}

    const orderedDays = [...allDays].sort((a, b) => a.date.localeCompare(b.date))
    const firstWeek = weekdayMondayOf(orderedDays[0].date)
    const lastWeek = weekdayMondayOf(orderedDays[orderedDays.length - 1].date)
    const weeks: string[] = []
    for (const cursor = new Date(firstWeek); cursor <= lastWeek; cursor.setDate(cursor.getDate() + 7)) {
      weeks.push(weekdayDateKey(cursor))
    }

    const dayByCell = new Map<string, WeekdayEdgeDay>()
    rows.forEach((row) => {
      row.days.forEach((day) => {
        dayByCell.set(`${row.key}:${weekdayDateKey(weekdayMondayOf(day.date))}`, day)
      })
    })

    const heatmapData: Array<Array<string | number>> = []
    rows.forEach((row, rowIndex) => {
      let cumulative = 0
      weeks.forEach((week, weekPosition) => {
        const day = dayByCell.get(`${row.key}:${week}`)
        if (day) cumulative = day.cumulative
        const date = new Date(`${week}T12:00:00`)
        date.setDate(date.getDate() + (WEEKDAY_OFFSET[row.key] ?? rowIndex))
        heatmapData.push([
          weekPosition,
          rowIndex,
          day?.sum ?? 0,
          day?.count ?? 0,
          day?.wins ?? 0,
          day?.losses ?? 0,
          day?.date ?? weekdayDateKey(date),
          cumulative,
        ])
      })
    })

    const maxAbs = Math.max(1, ...allDays.map((day) => Math.abs(day.sum)))
    const weekFormatter = new Intl.DateTimeFormat(localeOf(lang), { day: '2-digit', month: 'short' })
    const dayFormatter = new Intl.DateTimeFormat(localeOf(lang), { day: '2-digit', month: 'short', year: 'numeric' })
    const hasZoom = weeks.length > 10
    const visibleStart = Math.max(0, weeks.length - 10)

    return {
      animationDuration: 620,
      animationEasing: 'cubicOut',
      grid: {
        left: 72,
        right: 12,
        top: 18,
        bottom: hasZoom ? 52 : 34,
      },
      tooltip: {
        ...tooltipCommon(p),
        trigger: 'item',
        formatter: (params: unknown) => {
          const value = (params as { value: Array<string | number> }).value
          const sum = Number(value[2])
          const count = Number(value[3])
          const wins = Number(value[4])
          const losses = Number(value[5])
          const date = String(value[6])
          const cumulative = Number(value[7])
          const row = rows[Number(value[1])]
          const header = `
            <div style="font:600 12px/1.25 ${CHART_FONT};color:${p.ink50}">${row.label} · ${dayFormatter.format(new Date(`${date}T12:00:00`))}</div>
          `
          if (count === 0) {
            return `${header}<div style="margin-top:8px;font:500 11px/1.3 ${CHART_FONT};color:${p.ink200}">${t('bt.report.weekday.noTrades')}</div>`
          }
          const winRate = wins + losses > 0 ? Math.round((wins / (wins + losses)) * 100) : 0
          const breakEven = count - wins - losses
          return `
            ${header}
            <div style="margin-top:8px;font:700 19px/1 ${CHART_FONT};color:${sum >= 0 ? p.up : p.down}">${format(sum)}</div>
            <div style="display:grid;grid-template-columns:auto auto;gap:5px 18px;margin-top:10px;font:500 11px/1.25 ${CHART_FONT};color:${p.ink100}">
              <span>${t('bt.report.weekday.dayResult')}</span><strong style="color:${sum >= 0 ? p.up : p.down};text-align:right">${format(sum)}</strong>
              <span>${t('bt.report.tab.trades')}</span><strong style="color:${p.ink50};text-align:right">${count}</strong>
              <span>${t('bt.report.winRate')}</span><strong style="color:${p.ink50};text-align:right">${winRate}%</strong>
              <span>${t('bt.report.weekday.cumulative')}</span><strong style="color:${cumulative >= 0 ? p.up : p.down};text-align:right">${format(cumulative)}</strong>
            </div>
            <div style="margin-top:9px;font:600 10.5px/1.3 ${CHART_FONT};color:${p.ink100}">
              ${wins} ${t('bt.report.winShort')} · ${breakEven} ${t('bt.report.beShort')} · ${losses} ${t('bt.report.lossShort')}
            </div>
          `
        },
      },
      visualMap: {
        show: false,
        min: -maxAbs,
        max: maxAbs,
        dimension: 2,
        seriesIndex: 0,
        inRange: {
          color: [
            p.down,
            withAlpha(p.down, 0.24),
            withAlpha(p.ink200, 0.06),
            withAlpha(p.up, 0.24),
            p.up,
          ],
        },
      },
      xAxis: {
        type: 'category',
        data: weeks,
        axisLine: { lineStyle: { color: withAlpha(p.ink100, 0.18) } },
        axisTick: { show: false },
        axisLabel: {
          color: p.ink100,
          fontFamily: CHART_FONT,
          fontSize: 10.5,
          interval: weeks.length > 12 ? Math.ceil(weeks.length / 8) - 1 : 0,
          formatter: (week: string) => weekFormatter.format(new Date(`${week}T12:00:00`)),
        },
      },
      yAxis: {
        type: 'category',
        data: rows.map((row) => row.label),
        inverse: true,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          color: p.ink50,
          fontFamily: CHART_FONT,
          fontSize: 11.5,
          fontWeight: 650,
          margin: 14,
        },
      },
      dataZoom: hasZoom
        ? [
            {
              type: 'inside',
              xAxisIndex: 0,
              startValue: visibleStart,
              endValue: weeks.length - 1,
            },
            {
              type: 'slider',
              xAxisIndex: 0,
              startValue: visibleStart,
              endValue: weeks.length - 1,
              height: 12,
              bottom: 5,
              borderColor: 'transparent',
              backgroundColor: withAlpha(p.ink100, 0.06),
              fillerColor: withAlpha(p.accent, 0.18),
              handleStyle: { color: p.accent, borderColor: p.accent },
              moveHandleStyle: { color: p.accent },
              showDetail: false,
            },
          ]
        : [],
      series: [
        {
          name: t('bt.report.weekday.timeline'),
          type: 'heatmap',
          data: heatmapData,
          progressive: 500,
          itemStyle: {
            borderColor: withAlpha(p.ink50, 0.1),
            borderWidth: 3,
            borderRadius: 5,
          },
          label: {
            show: weeks.length <= 10,
            color: p.ink50,
            fontFamily: CHART_FONT,
            fontSize: 10,
            fontWeight: 700,
            formatter: (params: unknown) => {
              const value = (params as { value: Array<string | number> }).value
              return Number(value[3]) > 0 ? format(Number(value[2])) : ''
            },
          },
          emphasis: {
            itemStyle: {
              borderColor: p.accent,
              borderWidth: 2,
              shadowBlur: 12,
              shadowColor: withAlpha(p.accent, 0.22),
            },
          },
        },
      ],
    }
  }, [rows, format, lang, p, t])

  return <Chart option={option} height={height} />
}
/* ─── Monte-Carlo projection ────────────────────────────────────────────
 * Median path with a p10–p90 confidence band, drawn as a transparent base
 * plus a stacked spread (ECharts has no native band series). Dashed median:
 * this is a hypothesis, not history. */

export interface ProjPoint {
  i: number
  p10: number
  spread: number
  p50: number
}

export function ProjectionChart({
  points,
  format,
  formatAxis,
  height = 230,
}: {
  points: ProjPoint[]
  format: (n: number) => string
  formatAxis: (n: number) => string
  height?: number
}) {
  const { t } = useT()
  const p = useChartPalette()

  const option = useMemo<EChartsOption>(() => {
    const median = points.length ? points[points.length - 1].p50 : 0
    const color = median >= 0 ? p.up : p.down
    const endLabelValue = format(median)
    /* ECharts clips end labels at the canvas edge. Reserve enough plot space
     * for the actual formatted value, including longer money-mode amounts,
     * instead of relying on a fixed right inset that only fits short labels. */
    const endLabelReserve = Math.min(132, Math.max(68, endLabelValue.length * 7 + 24))
    return {
      animationDuration: 620,
      animationEasing: 'cubicOut',
      grid: { top: 22, right: endLabelReserve, bottom: 20, left: 8, containLabel: true },
      tooltip: {
        trigger: 'axis',
        ...tooltipCommon(p),
        axisPointer: crosshair(p, formatAxis),
        formatter: (params: unknown) => {
          const arr = params as { dataIndex: number }[]
          if (!arr?.length) return ''
          const d = points[arr[0].dataIndex]
          if (!d) return ''
          return `
            <div style="font:500 10px/1.2 ${CHART_FONT};letter-spacing:.12em;text-transform:uppercase;color:${p.ink200}">${t('bt.report.projection.after')} ${d.i} ${t('bt.report.trades')}</div>
            <div style="margin-top:5px;font:600 17px/1 ${CHART_FONT};color:${d.p50 > 0 ? p.up : d.p50 < 0 ? p.down : p.ink200}">${format(d.p50)}</div>
            <div style="margin-top:5px;font:400 11px/1 ${CHART_FONT};color:${p.ink200}">p10 ${format(d.p10)} · p90 ${format(d.p10 + d.spread)}</div>
          `
        },
      },
      xAxis: {
        type: 'category',
        data: points.map((d) => (d.i === 0 ? 'now' : `+${d.i}`)),
        boundaryGap: false,
        ...axisCommon(p),
        axisLabel: { color: p.ink100, fontFamily: CHART_FONT, fontSize: 11, margin: 10, hideOverlap: true },
      },
      yAxis: {
        type: 'value',
        /* No `scale`, plus explicit padding above and below: the series floats
         * inside the field with breathing room instead of stretching edge to
         * edge (the look of ECharts' own line demo). */
        boundaryGap: ['14%', '20%'],
        ...axisCommon(p),
        axisLabel: {
          color: p.ink100,
          fontFamily: CHART_FONT,
          fontSize: 11,
          margin: 14,
          formatter: (v: number) => formatAxis(v),
        },
      },
      series: [
        {
          type: 'line',
          stack: 'band',
          data: points.map((d) => d.p10),
          lineStyle: { opacity: 0 },
          showSymbol: false,
          silent: true,
          areaStyle: { color: 'transparent' },
          tooltip: { show: false },
        },
        {
          type: 'line',
          stack: 'band',
          data: points.map((d) => d.spread),
          lineStyle: { opacity: 0 },
          showSymbol: false,
          silent: true,
          areaStyle: { color: withAlpha(color, p.isLight ? 0.1 : 0.08) },
          tooltip: { show: false },
        },
        {
          type: 'line',
          data: points.map((d) => d.p50),
          smooth: 0.2,
          showSymbol: false,
          lineStyle: { width: 1.75, color, type: 'dashed' },
          endLabel: {
            show: true,
            color: p.ink50,
            backgroundColor: p.bg,
            borderColor: p.gridStrong,
            borderWidth: 1,
            padding: [3, 6],
            borderRadius: 4,
            fontFamily: CHART_FONT,
            fontSize: 11,
            fontWeight: 600,
            formatter: () => endLabelValue,
            distance: 6,
          },
          markLine: {
            silent: true,
            symbol: 'none',
            label: { show: false },
            lineStyle: { color: p.gridStrong, width: 1, type: 'dashed' },
            data: [{ yAxis: 0 }],
          },
        },
      ],
    }
  }, [points, p, format, formatAxis, t])

  return <Chart option={option} height={height} />
}
