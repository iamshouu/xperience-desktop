import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronDown } from 'lucide-react'
import TickerLogo from './TickerLogo'
import NarrativeTag from './NarrativeTag'
import { planCovers, type TradingPlan } from '../lib/tradingPlans'
import { useT } from '../hooks/useT'

/* Pick the plan a trade belongs to. Plans written for this asset and covering
 * this date float to the top — those are the ones a trade can actually be
 * scored against. */

interface Props {
  value: string | null
  onChange: (id: string | null) => void
  plans: TradingPlan[]
  /* The trade being written, so the right plans surface first. */
  symbol: string
  date: string
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
function shortDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`
}
function range(p: TradingPlan): string {
  return p.dateFrom === p.dateTo ? shortDate(p.dateFrom) : `${shortDate(p.dateFrom)} — ${shortDate(p.dateTo)}`
}

export default function PlanPicker({ value, onChange, plans, symbol, date }: Props) {
  const { t } = useT()
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (popoverRef.current?.contains(e.target as Node)) return
      if (triggerRef.current?.contains(e.target as Node)) return
      setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  const fits = (p: TradingPlan) => (!p.symbol || p.symbol === symbol) && planCovers(p, date)
  const ordered = [...plans].sort((a, b) => Number(fits(b)) - Number(fits(a)))
  const selected = plans.find((p) => p.id === value) ?? null

  const select = (id: string | null) => {
    onChange(id)
    setOpen(false)
  }

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={[
          'flex h-10 w-full items-center justify-between gap-2 rounded-lg border bg-[rgb(var(--overlay)/0.02)] px-3 text-left transition-colors',
          open ? 'border-accent-dim bg-[rgb(var(--overlay)/0.04)]' : 'border-[rgb(var(--overlay)/0.08)] hover:bg-[rgb(var(--overlay)/0.04)]',
        ].join(' ')}
      >
        {selected ? (
          <span className="flex min-w-0 items-center gap-2">
            {selected.symbol && <TickerLogo symbol={selected.symbol} size={16} />}
            <span className="font-mono text-[12.5px] font-medium text-ink-50">{selected.symbol}</span>
            <span className="truncate text-[12.5px] text-ink-100">{selected.title}</span>
          </span>
        ) : (
          <span className="text-[13px] text-ink-100">{t('atm.noPlan')}</span>
        )}
        <ChevronDown
          size={15}
          className={['shrink-0 text-ink-100 transition-transform duration-200', open ? 'rotate-180' : ''].join(' ')}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            ref={popoverRef}
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
            className="absolute left-0 top-[calc(100%+8px)] z-[90] w-[340px] max-w-[88vw] overflow-hidden rounded-xl border border-[rgb(var(--overlay)/0.08)] bg-ink-800/97 shadow-[0_24px_70px_-24px_rgba(0,0,0,0.8)] backdrop-blur-xl"
            style={{ transformOrigin: 'top left' }}
          >
            <div className="max-h-[300px] overflow-y-auto p-1.5">
              <button
                type="button"
                onClick={() => select(null)}
                className={[
                  'flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[12.5px] transition-colors',
                  value == null ? 'bg-[rgb(var(--overlay)/0.06)] text-ink-50' : 'text-ink-100 hover:bg-[rgb(var(--overlay)/0.05)]',
                ].join(' ')}
              >
                {t('atm.noPlan')}
                {value == null && <Check size={13} className="text-ink-100" />}
              </button>

              {ordered.length > 0 && <div className="my-1 h-px bg-[rgb(var(--overlay)/0.06)]" />}

              {ordered.map((p) => {
                const active = p.id === value
                const suggested = fits(p)
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => select(p.id)}
                    className={[
                      'flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors',
                      active ? 'bg-[rgb(var(--overlay)/0.06)]' : 'hover:bg-[rgb(var(--overlay)/0.05)]',
                      suggested ? '' : 'opacity-60',
                    ].join(' ')}
                  >
                    {p.symbol && <TickerLogo symbol={p.symbol} size={18} />}
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="font-mono text-[12.5px] font-medium text-ink-50">{p.symbol || '—'}</span>
                        <NarrativeTag narrative={p.narrative} />
                      </span>
                      <span className="mt-0.5 block truncate text-[12px] text-ink-100">{p.title}</span>
                      <span className="mt-0.5 block font-mono text-[10.5px] text-ink-100">{range(p)}</span>
                    </span>
                    {active && <Check size={13} className="mt-1 shrink-0 text-ink-100" />}
                  </button>
                )
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
