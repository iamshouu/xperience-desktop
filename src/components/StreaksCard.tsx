import { useRef, useState } from 'react'
import { motion } from 'motion/react'
import type { ComputedTrade } from '../lib/trades'
import { realizedR } from '../lib/trades'
import { localeOf } from '../lib/i18n'
import { useT } from '../hooks/useT'
import MetricInfoModal from './MetricInfoModal'
import WidgetEmpty from './WidgetEmpty'

const UP = 'var(--color-up)'
const DOWN = 'var(--color-down)'
const BE = 'var(--color-ink-300)'
const RIBBON = 28

interface Props {
  trades: ComputedTrade[]
}

function compute(trades: ComputedTrade[]) {
  const sorted = [...trades]
    .filter((t) => t.status === 'closed')
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.createdAt - b.createdAt))
  const results = sorted.map((t) => t.effectiveResult)

  let curType: 'win' | 'lose' | null = null
  let curLen = 0
  for (let i = results.length - 1; i >= 0; i--) {
    const r = results[i]
    if (r === 'be') break
    if (curType === null) { curType = r; curLen = 1 }
    else if (r === curType) curLen++
    else break
  }

  let maxWin = 0, maxLoss = 0, runW = 0, runL = 0
  for (const r of results) {
    if (r === 'win') { runW++; runL = 0; if (runW > maxWin) maxWin = runW }
    else if (r === 'lose') { runL++; runW = 0; if (runL > maxLoss) maxLoss = runL }
    else { runW = 0; runL = 0 }
  }

  const wl = results.filter((r) => r !== 'be')
  const W = wl.filter((r) => r === 'win').length
  const L = wl.length - W
  let runs = 0
  for (let i = 0; i < wl.length; i++) if (i === 0 || wl[i] !== wl[i - 1]) runs++
  let z = NaN
  const N = W + L
  if (W > 0 && L > 0 && N > 1) {
    const er = (2 * W * L) / N + 1
    const variance = (2 * W * L * (2 * W * L - N)) / (N * N * (N - 1))
    const sd = Math.sqrt(variance)
    if (sd > 0) z = (runs - er) / sd
  }

  return { sorted, results, curType, curLen, maxWin, maxLoss, z }
}

function zVerdict(z: number): { key: string; color: string } {
  if (Number.isNaN(z)) return { key: 'wstk.zNA', color: 'var(--color-ink-200)' }
  if (z <= -1.96) return { key: 'wstk.zStreaky', color: 'var(--color-be)' }
  if (z >= 1.96) return { key: 'wstk.zChoppy', color: 'var(--color-be)' }
  return { key: 'wstk.zRandom', color: 'var(--color-ink-200)' }
}

export default function StreaksCard({ trades }: Props) {
  const { t, lang } = useT()
  const s = compute(trades)
  const ribbonRef = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<{ idx: number; x: number } | null>(null)

  if (s.results.length === 0) {
    return <WidgetEmpty title={t('wstk.title')} hint={t('wstk.empty')} />
  }

  const headColor = s.curType === 'win' ? UP : s.curType === 'lose' ? DOWN : 'var(--color-ink-200)'
  const headVal = s.curType === 'win' ? `+${s.curLen}` : s.curType === 'lose' ? `−${s.curLen}` : '—'
  const zv = zVerdict(s.z)
  const zStr = Number.isNaN(s.z) ? '—' : `${s.z >= 0 ? '+' : '−'}${Math.abs(s.z).toFixed(1)}`
  const ribbon = s.sorted.slice(-RIBBON)

  const onMove = (e: React.MouseEvent) => {
    const wrap = ribbonRef.current
    if (!wrap) return
    const rect = wrap.getBoundingClientRect()
    const x = e.clientX - rect.left
    const idx = Math.max(0, Math.min(ribbon.length - 1, Math.floor((x / rect.width) * ribbon.length)))
    const halfW = 78
    setHover({ idx, x: Math.min(Math.max(x, halfW), rect.width - halfW) })
  }

  const ht = hover ? ribbon[hover.idx] : null
  const htR = ht ? realizedR(ht) : 0
  const htRStr = ht ? (ht.effectiveResult === 'be' ? 'B/E' : `${htR > 0 ? '+' : htR < 0 ? '−' : ''}${Math.abs(htR).toFixed(2)}R`) : ''
  const htColor = ht ? (ht.effectiveResult === 'win' ? UP : ht.effectiveResult === 'lose' ? DOWN : 'var(--color-ink-200)') : ''
  const htDate = ht ? new Date(`${ht.date}T00:00:00`).toLocaleDateString(localeOf(lang), { day: 'numeric', month: 'short' }) : ''

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="liquid-glass flex h-full flex-col overflow-hidden rounded-2xl p-5"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[13px] font-semibold tracking-[-0.01em] text-ink-50">{t('wstk.title')}</span>
        <MetricInfoModal
          title={t('wstk.title')}
          sections={[
            { heading: t('minfo.whatIs'), body: t('wstk.whatIs') },
            { heading: t('minfo.why'), body: t('wstk.why') },
            { heading: t('minfo.howRead'), body: t('wstk.howRead') },
          ]}
        />
      </div>

      <div className="mt-3 flex items-baseline gap-2.5">
        <span className="font-mono leading-none tabular-nums" style={{ fontSize: 34, fontWeight: 600, letterSpacing: '-0.02em', color: headColor }}>
          {headVal}
        </span>
      </div>
      <div className="mt-1.5 text-[12px] text-ink-100">{t('wstk.currentStreak')}</div>

      <div
        ref={ribbonRef}
        onMouseMove={onMove}
        onMouseLeave={() => setHover(null)}
        className="relative mt-4 flex items-center gap-[3px]"
      >
        {ribbon.map((tr, i) => {
          const r = tr.effectiveResult
          const active = hover?.idx === i
          return (
            <span
              key={tr.id}
              className="h-3.5 flex-1 rounded-[2px]"
              style={{
                background: r === 'win' ? UP : r === 'lose' ? DOWN : BE,
                opacity: active ? 1 : r === 'be' ? 0.7 : 0.9,
                outline: active ? '1.5px solid rgba(255,255,255,0.5)' : 'none',
                outlineOffset: 1,
                transition: 'opacity 120ms ease',
              }}
            />
          )
        })}

        {ht && (
          <div
            className="pointer-events-none absolute bottom-[calc(100%+9px)] z-20 w-[156px] -translate-x-1/2 rounded-lg border border-ink-500 bg-ink-950/92 px-2.5 py-2 shadow-[0_16px_40px_-16px_rgba(0,0,0,0.55)] backdrop-blur-sm"
            style={{ left: hover!.x }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-mono text-[11.5px] font-semibold text-ink-50">{ht.symbol}</span>
              <span className="shrink-0 text-[9px] font-semibold uppercase tracking-[0.1em]" style={{ color: ht.side === 'long' ? UP : DOWN }}>
                {ht.side === 'long' ? t('tshare.long') : t('tshare.short')}
              </span>
            </div>
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <span className="font-mono text-[12px] font-semibold tabular-nums" style={{ color: htColor }}>{htRStr}</span>
              <span className="font-mono text-[10px] tabular-nums text-ink-100">{htDate}</span>
            </div>
          </div>
        )}
      </div>

      <div className="mt-auto flex flex-col gap-2.5 border-t border-ink-500 pt-3.5">
        <Row label={t('wstk.maxWins')} value={String(s.maxWin)} valueColor={UP} />
        <Row label={t('wstk.maxLosses')} value={String(s.maxLoss)} valueColor={DOWN} />
        <Row label={t('wstk.zscore')} value={zStr} tag={t(zv.key)} tagColor={zv.color} />
      </div>
    </motion.div>
  )
}

function Row({ label, value, valueColor, tag, tagColor }: { label: string; value: string; valueColor?: string; tag?: string; tagColor?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-[12px] text-ink-100">{label}</span>
      <span className="flex items-baseline gap-1.5">
        {tag && <span className="text-[9.5px] font-semibold uppercase tracking-[0.12em]" style={{ color: tagColor }}>{tag}</span>}
        <span className="font-mono text-[12.5px] font-semibold leading-none tabular-nums text-ink-50" style={valueColor ? { color: valueColor } : undefined}>{value}</span>
      </span>
    </div>
  )
}
