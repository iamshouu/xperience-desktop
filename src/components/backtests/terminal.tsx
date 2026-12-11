import type { CSSProperties, ReactNode } from 'react'

export const BACKTEST_SURFACE_PATTERN: CSSProperties = {
  backgroundImage: [
    'repeating-linear-gradient(90deg, transparent 0, transparent 159px, rgb(var(--overlay) / 0.035) 160px)',
    'repeating-linear-gradient(90deg, transparent 0, transparent 639px, rgb(var(--overlay) / 0.075) 640px)',
    'linear-gradient(180deg, rgb(var(--overlay) / 0.045) 0, transparent 250px)',
  ].join(','),
}

export function TerminalBackdrop({ children }: { children: ReactNode }) {
  return (
    <div className="relative -mx-6 -mb-24 -mt-3 min-h-screen overflow-hidden px-6 sm:-mx-8 sm:px-8 lg:-mx-12 lg:px-12 2xl:-mx-16 2xl:px-16">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-ink-950" />
      <div aria-hidden className="pointer-events-none absolute inset-0" style={BACKTEST_SURFACE_PATTERN} />
      <div className="relative">{children}</div>
    </div>
  )
}

export function Panel({
  children,
  className = '',
  accent,
}: {
  children: ReactNode
  className?: string
  accent?: string | null
}) {
  return (
    <div
      className={['relative rounded-lg border border-ink-600 bg-ink-800/70', className].join(' ')}
      style={accent ? { boxShadow: `inset 2px 0 0 ${accent}` } : undefined}
    >
      {children}
    </div>
  )
}

export function TLabel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={['font-mono text-[10px] uppercase tracking-[0.22em] text-ink-50', className].join(' ')}
    >
      {children}
    </span>
  )
}

export function WLBar({
  wins,
  losses,
  bes,
  height = 6,
}: {
  wins: number
  losses: number
  bes: number
  height?: number
}) {
  const total = wins + losses + bes
  const seg = (n: number) => (total > 0 ? `${(n / total) * 100}%` : '0%')
  return (
    <div
      className="flex w-full overflow-hidden rounded-full bg-ink-600"
      style={{ height }}
      aria-hidden
    >
      {wins > 0 && <div style={{ width: seg(wins), background: 'var(--color-up)' }} />}
      {bes > 0 && <div style={{ width: seg(bes), background: 'var(--color-ink-400)' }} />}
      {losses > 0 && <div style={{ width: seg(losses), background: 'var(--color-down)' }} />}
    </div>
  )
}

export function Sparkline({ points, color }: { points: number[]; color: string }) {
  if (points.length < 2) {
    return (
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full" aria-hidden>
        <line x1="0" y1="50" x2="100" y2="50" stroke="var(--color-ink-500)" strokeWidth="1" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
      </svg>
    )
  }
  const min = Math.min(...points)
  const max = Math.max(...points)
  const range = max - min || 1
  const n = points.length
  const xy = points.map((p, i) => [(i / (n - 1)) * 100, 96 - ((p - min) / range) * 92] as const)
  const line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join(' ')
  const area = `${line} L100 100 L0 100 Z`
  const gid = `bt-spark-${color.replace(/[^a-z0-9]/gi, '')}`
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full" aria-hidden>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gid})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

export function TooltipCard({
  label,
  value,
  valueColor,
  foot,
}: {
  label: string
  value: string
  valueColor?: string
  foot?: string
}) {
  return (
    <div className="relative min-w-[112px] overflow-hidden rounded-lg border border-ink-500 bg-ink-900/95 shadow-[0_18px_44px_-18px_rgba(0,0,0,0.85)] backdrop-blur-md">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/70 to-transparent" />
      <div className="px-3 py-2">
        <div className="font-mono text-[9px] uppercase tracking-[0.2em] text-ink-100">{label}</div>
        <div
          className="mt-0.5 font-mono text-[15px] font-medium leading-none tabular-nums text-ink-50"
          style={valueColor ? { color: valueColor } : undefined}
        >
          {value}
        </div>
        {foot && <div className="mt-1 font-mono text-[10px] tabular-nums text-ink-100">{foot}</div>}
      </div>
    </div>
  )
}


export function fmtR(n: number): string {
  const sign = n > 0 ? '+' : n < 0 ? '−' : ''
  return `${sign}${Math.abs(n).toFixed(2)}R`
}

export function fmtPF(n: number): string {
  return Number.isFinite(n) ? n.toFixed(2) : '∞'
}

export function toneOf(n: number): string {
  return n > 0 ? 'var(--color-up)' : n < 0 ? 'var(--color-down)' : 'var(--color-ink-200)'
}
