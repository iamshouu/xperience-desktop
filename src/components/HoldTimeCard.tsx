import { useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { Clock } from 'lucide-react'
import { useT } from '../hooks/useT'
import WidgetEmpty from './WidgetEmpty'


type Side = 'long' | 'short'
type View = 'all' | Side
export interface HoldSample {
  minutes: number
  side: Side
}

const VIEWS: { id: View; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'long', label: 'Long' },
  { id: 'short', label: 'Short' },
]

const DEMO_HOLD: HoldSample[] = [
  { minutes: 12, side: 'long' },
  { minutes: 8, side: 'short' },
  { minutes: 45, side: 'long' },
  { minutes: 22, side: 'short' },
  { minutes: 95, side: 'long' },
  { minutes: 180, side: 'short' },
  { minutes: 60, side: 'long' },
  { minutes: 140, side: 'short' },
  { minutes: 75, side: 'long' },
  { minutes: 30, side: 'short' },
  { minutes: 240, side: 'long' },
  { minutes: 90, side: 'short' },
  { minutes: 410, side: 'long' },
  { minutes: 18, side: 'short' },
  { minutes: 320, side: 'long' },
  { minutes: 50, side: 'short' },
  { minutes: 1560, side: 'long' },
  { minutes: 35, side: 'short' },
]

interface Props {
  data?: HoldSample[]
}

function fmtDuration(mins: number): string {
  if (!Number.isFinite(mins) || mins <= 0) return '—'
  if (mins < 60) return `${Math.round(mins)}m`
  const totalH = mins / 60
  if (totalH < 24) {
    const h = Math.floor(totalH)
    const m = Math.round(mins - h * 60)
    return m > 0 ? `${h}h ${m}m` : `${h}h`
  }
  const totalD = totalH / 24
  const d = Math.floor(totalD)
  const h = Math.round(totalH - d * 24)
  return h > 0 ? `${d}d ${h}h` : `${d}d`
}

interface TradingStyle {
  label: string
  color: string
}
function styleFor(avgMin: number): TradingStyle {
  if (avgMin < 60) return { label: 'Scalper', color: 'var(--color-ink-50)' }
  if (avgMin < 60 * 24) return { label: 'Intraday', color: 'var(--color-ink-50)' }
  if (avgMin < 60 * 24 * 7) return { label: 'Swing', color: 'var(--color-ink-50)' }
  return { label: 'Position', color: 'var(--color-ink-50)' }
}

interface SideStat {
  count: number
  avg: number
  median: number
  min: number
  max: number
}
function computeSide(vals: number[]): SideStat | null {
  const v = vals.filter((x) => Number.isFinite(x) && x > 0).sort((a, b) => a - b)
  if (v.length === 0) return null
  const mid = Math.floor(v.length / 2)
  return {
    count: v.length,
    avg: v.reduce((a, b) => a + b, 0) / v.length,
    median: v.length % 2 === 0 ? (v[mid - 1] + v[mid]) / 2 : v[mid],
    min: v[0],
    max: v[v.length - 1],
  }
}

export default function HoldTimeCard({ data = DEMO_HOLD }: Props) {
  const { t } = useT()
  const [view, setView] = useState<View>('all')

  const stats = useMemo(() => {
    const all = data.filter((d) => Number.isFinite(d.minutes) && d.minutes > 0)
    return {
      all: computeSide(all.map((d) => d.minutes)),
      long: computeSide(all.filter((d) => d.side === 'long').map((d) => d.minutes)),
      short: computeSide(all.filter((d) => d.side === 'short').map((d) => d.minutes)),
    }
  }, [data])

  if (!stats.all) {
    return <WidgetEmpty title={t('whold.title')} hint={t('whold.empty')} />
  }

  const sel = stats[view]

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="liquid-glass flex h-full flex-col overflow-hidden rounded-2xl p-5"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-[13px] font-semibold tracking-[-0.01em] text-ink-50">
          {t('whold.title')}
        </span>
        <div className="xp-segmented flex shrink-0 rounded-lg border border-ink-500 bg-[rgb(var(--overlay)/0.05)] p-0.5">
          {VIEWS.map((v) => {
            const active = view === v.id
            return (
              <button aria-pressed={active}
                key={v.id}
                type="button"
                onClick={() => setView(v.id)}
                className={[
                  'rounded-md px-2.5 py-1 text-[10.5px] font-medium uppercase tracking-[0.06em] transition-colors',
                  active ? 'bg-ink-50 text-ink-950' : 'text-ink-100 hover:text-ink-50',
                ].join(' ')}
              >
                {v.label}
              </button>
            )
          })}
        </div>
      </div>

      {sel ? (
        <motion.div
          key={view}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-1 flex-col"
        >
          <div className="mt-4 flex items-end justify-between gap-3">
            <div>
              <span
                className="font-mono leading-none tracking-[-0.02em] text-ink-50"
                style={{ fontSize: 34, fontWeight: 600 }}
              >
                {fmtDuration(sel.avg)}
              </span>
              <div className="mt-2.5 text-[10px] uppercase tracking-[0.16em] text-ink-100">
                {view === 'all'
                  ? t('whold.avgHold')
                  : view === 'long'
                    ? t('whold.avgHoldLong')
                    : t('whold.avgHoldShort')}
              </div>
            </div>
            <span className="mb-0.5 inline-flex items-center gap-1.5 rounded-md border border-ink-500 bg-[rgb(var(--overlay)/0.05)] px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-[0.08em]">
              <Clock
                size={12}
                strokeWidth={2.25}
                style={{ color: styleFor(sel.avg).color }}
              />
              <span style={{ color: styleFor(sel.avg).color }}>
                {styleFor(sel.avg).label}
              </span>
            </span>
          </div>

          <div className="mt-5 flex flex-col gap-2.5 border-t border-ink-500 pt-4">
            <StatRow label={t('whold.shortest')} value={fmtDuration(sel.min)} />
            <StatRow label={t('whold.mean')} value={fmtDuration(sel.avg)} />
            <StatRow label={t('whold.longest')} value={fmtDuration(sel.max)} />
            <StatRow label={t('whold.trades')} value={`${sel.count}`} muted />
          </div>
        </motion.div>
      ) : (
        <div className="flex flex-1 items-center justify-center text-center text-[12px] text-ink-100">
          {view === 'long' ? t('whold.noLong') : t('whold.noShort')}
        </div>
      )}
    </motion.div>
  )
}


function StatRow({
  label,
  value,
  muted,
}: {
  label: string
  value: string
  muted?: boolean
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-[12px] text-ink-100">{label}</span>
      <span
        className={`font-mono text-[12.5px] font-semibold leading-none tabular-nums ${
          muted ? 'text-ink-100' : 'text-ink-50'
        }`}
      >
        {value}
      </span>
    </div>
  )
}
