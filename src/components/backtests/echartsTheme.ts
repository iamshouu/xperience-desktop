import { useSyncExternalStore } from 'react'
import { onThemeChange } from '../../lib/theme'

/* ─── CSS tokens → ECharts ──────────────────────────────────────────────
 * ECharts paints to <canvas>, which cannot resolve `var(--color-up)` — it
 * needs literal colours. So we read the computed values off :root once, and
 * re-read them whenever the theme flips. Everything chart-side consumes this
 * palette instead of hard-coded hexes, which keeps both themes honest. */

export interface ChartPalette {
  up: string
  down: string
  accent: string
  ink50: string
  ink100: string
  ink200: string
  ink300: string
  /* Hairlines / grid — already theme-aware via the --overlay base. */
  grid: string
  gridStrong: string
  /* Plot-area border — stronger than a gridline so the field visibly ends. */
  axisLine: string
  surface: string
  surfaceSoft: string
  /* Page background, used to knock holes in marks so they read as cut-outs. */
  bg: string
  isLight: boolean
}

function readVar(styles: CSSStyleDeclaration, name: string, fallback: string): string {
  const v = styles.getPropertyValue(name).trim()
  return v || fallback
}

function readPalette(): ChartPalette {
  if (typeof document === 'undefined') {
    return {
      up: '#10b77f', down: '#ef4343', accent: '#f2f2f2',
      ink50: '#f2f2f2', ink100: '#e6e6e6', ink200: '#b3b3b3', ink300: '#8c8c8c',
      grid: 'rgba(255,255,255,0.07)', gridStrong: 'rgba(255,255,255,0.16)', axisLine: 'rgba(255,255,255,0.34)',
      surface: 'rgba(255,255,255,0.045)', surfaceSoft: 'rgba(255,255,255,0.025)',
      bg: '#0d0d0d', isLight: false,
    }
  }
  const s = getComputedStyle(document.documentElement)
  const isLight = document.documentElement.getAttribute('data-theme') === 'light'
  /* --overlay is an "R G B" triplet that already flips per theme. */
  const overlay = readVar(s, '--overlay', isLight ? '17 18 22' : '255 255 255')
  const ov = (a: number) => `rgba(${overlay.split(/\s+/).join(',')},${a})`
  return {
    up: readVar(s, '--color-up', isLight ? '#15803d' : '#10b77f'),
    down: readVar(s, '--color-down', isLight ? '#b91c1c' : '#ef4343'),
    accent: readVar(s, '--color-accent', isLight ? '#0d0f12' : '#f2f2f2'),
    ink50: readVar(s, '--color-ink-50', isLight ? '#0d0f12' : '#f2f2f2'),
    ink100: readVar(s, '--color-ink-100', isLight ? '#1f2329' : '#e6e6e6'),
    ink200: readVar(s, '--color-ink-200', isLight ? '#474d57' : '#b3b3b3'),
    ink300: readVar(s, '--color-ink-300', isLight ? '#6a717c' : '#8c8c8c'),
    grid: ov(0.07),
    gridStrong: ov(0.2),
    axisLine: ov(isLight ? 0.4 : 0.34),
    surface: ov(0.045),
    surfaceSoft: ov(0.025),
    bg: readVar(s, '--color-ink-900', isLight ? '#e6e8ee' : '#0d0d0d'),
    isLight,
  }
}

let paletteSnapshot = readPalette()
const paletteListeners = new Set<() => void>()
let stopPaletteWatch: (() => void) | null = null

function refreshPalette() {
  paletteSnapshot = readPalette()
  for (const listener of paletteListeners) listener()
}

function subscribePalette(listener: () => void): () => void {
  paletteListeners.add(listener)
  if (paletteListeners.size === 1 && typeof document !== 'undefined') {
    /* One shared observer serves every ECharts widget instead of allocating
     * an event subscription + MutationObserver per chart. */
    const offTheme = onThemeChange(refreshPalette)
    const observer = new MutationObserver(refreshPalette)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    })
    stopPaletteWatch = () => {
      offTheme()
      observer.disconnect()
    }
    /* The theme may have changed while no chart was mounted. Re-read once on
     * the first subscription so a returning report never receives a stale
     * light/dark palette. */
    refreshPalette()
  }

  return () => {
    paletteListeners.delete(listener)
    if (paletteListeners.size === 0) {
      stopPaletteWatch?.()
      stopPaletteWatch = null
    }
  }
}

const getPaletteSnapshot = () => paletteSnapshot

export function useChartPalette(): ChartPalette {
  return useSyncExternalStore(subscribePalette, getPaletteSnapshot, getPaletteSnapshot)
}

/* Shared axis / tooltip furniture so every chart in the report speaks the
 * same visual language. */
export const CHART_FONT = "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace"

/* Instrument-panel axis: a real baseline, outward tick marks like a measuring
 * scale, and gridlines that stay on. Reading a value off the chart should not
 * require hovering. */
export function axisCommon(p: ChartPalette) {
  return {
    /* A definite border, not a hint: the plot area has to visibly end. */
    axisLine: { show: true, lineStyle: { color: p.axisLine, width: 1 } },
    axisTick: {
      show: true,
      length: 4,
      inside: false,
      lineStyle: { color: p.axisLine, width: 1 },
    },
    axisLabel: { color: p.ink100, fontFamily: CHART_FONT, fontSize: 11 },
    splitLine: { show: true, lineStyle: { color: p.grid, width: 1 } },
  }
}

/* A compact research readout: crisp enough for exact values, but visually
 * connected to the rounded report surfaces around the canvas. */
export function tooltipCommon(p: ChartPalette) {
  return {
    backgroundColor: p.isLight ? 'rgba(255,255,255,0.99)' : 'rgba(13,14,19,0.98)',
    borderColor: p.isLight ? 'rgba(15,18,24,0.22)' : 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    padding: [10, 12] as [number, number],
    extraCssText: 'border-radius:8px;box-shadow:0 16px 38px rgba(0,0,0,.24)',
    textStyle: { color: p.ink50, fontFamily: CHART_FONT, fontSize: 12 },
  }
}

/* Crosshair that prints its coordinates on both scales — the way a trading
 * terminal does it. */
export function crosshair(p: ChartPalette, fmtY?: (n: number) => string) {
  return {
    type: 'cross' as const,
    lineStyle: { color: p.gridStrong, width: 1, type: 'solid' as const },
    crossStyle: { color: p.gridStrong, width: 1, type: 'solid' as const },
    label: {
      backgroundColor: p.isLight ? '#0d0f12' : '#f2f2f2',
      color: p.isLight ? '#e6e8ee' : '#0d0d0d',
      borderRadius: 4,
      fontFamily: CHART_FONT,
      fontSize: 10.5,
      padding: [3, 6] as [number, number],
      /* `value` is ScaleDataValue (can be a Date on time axes), so accept it
       * wide and only reformat the numeric Y readout. */
      formatter: fmtY
        ? (params: { value?: unknown; axisDimension?: unknown }) => {
            const v = params.value
            if (params.axisDimension === 'y' && typeof v === 'number') return fmtY(v)
            /* Category ticks are strings; anything else has no useful readout. */
            return typeof v === 'string' || typeof v === 'number' ? String(v) : ''
          }
        : undefined,
    },
  }
}

/* Flat translucent fill. The old top-to-bottom fade read as decoration;
 * a constant wash just marks the area under the curve. */
export function flatFill(color: string, alpha = 0.1) {
  return withAlpha(color, alpha)
}

/* Accepts #rrggbb / #rgb / rgb() / rgba() and re-emits with a new alpha. */
export function withAlpha(color: string, alpha: number): string {
  const c = color.trim()
  if (c.startsWith('#')) {
    const hex = c.slice(1)
    const full = hex.length === 3 ? hex.split('').map((ch) => ch + ch).join('') : hex
    const n = parseInt(full.slice(0, 6), 16)
    if (Number.isNaN(n)) return c
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`
  }
  const m = c.match(/rgba?\(([^)]+)\)/)
  if (m) {
    const [r, g, b] = m[1].split(',').map((x) => x.trim())
    return `rgba(${r},${g},${b},${alpha})`
  }
  return c
}
