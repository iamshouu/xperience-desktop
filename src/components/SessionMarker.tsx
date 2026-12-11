import { SESSION_COLORS, type TradeSession } from '../lib/trades'

// Session display language — replaces the old pulsing dot (see CLAUDE.md: pulsing
// status dots are banned). The trading day is one weighted 24h ribbon; a static
// "now" hairline + a brighter active segment is the live cue (no animation).
// In tight spots the ribbon degrades to a single rectangular segment (SessionSwatch).

// UTC-hour weights per session, matching sessionForTime() boundaries (sum = 24).
const SESSION_SPANS: [TradeSession, number][] = [
  ['asia', 7],
  ['frankfurt', 1],
  ['london', 5],
  ['ny', 9],
  ['off', 2],
]

export function SessionRibbon({
  active,
  weekend = false,
  className = '',
}: {
  active: TradeSession
  weekend?: boolean
  className?: string
}) {
  const now = new Date()
  const nowPct = ((now.getUTCHours() * 60 + now.getUTCMinutes()) / 1440) * 100
  return (
    <span
      aria-hidden
      className={[
        'relative block shrink-0 overflow-hidden rounded-sm ring-1 ring-inset ring-[rgb(var(--overlay)/0.10)]',
        className,
      ].join(' ')}
    >
      <span className="flex h-full w-full">
        {SESSION_SPANS.map(([s, span]) => {
          const on = weekend ? s === 'off' : s === active
          return (
            <span
              key={s}
              className={[
                'h-full transition-opacity duration-300',
                on
                  ? 'opacity-90 [[data-theme=light]_&]:opacity-70'
                  : 'opacity-30 [[data-theme=light]_&]:opacity-25',
              ].join(' ')}
              style={{ flex: span, background: SESSION_COLORS[s] }}
            />
          )
        })}
      </span>
      <span
        className="absolute top-0 h-full w-px bg-ink-50 [[data-theme=light]_&]:bg-ink-950/80"
        style={{ left: `${nowPct}%` }}
      />
    </span>
  )
}

// Small ribbon "segment" marker for pills/chips/badges where a full ribbon is too
// busy. Rectangular, color confined to the swatch; light-theme ring + slight mute
// keep bright hues from blooming on the grey page.
export function SessionSwatch({
  session,
  className = '',
}: {
  session: TradeSession
  className?: string
}) {
  return (
    <span
      aria-hidden
      className={[
        'inline-block h-2.5 w-3 shrink-0 rounded-sm ring-1 ring-inset ring-[rgb(var(--overlay)/0.12)] [[data-theme=light]_&]:opacity-80',
        className,
      ].join(' ')}
      style={{ background: SESSION_COLORS[session] }}
    />
  )
}
