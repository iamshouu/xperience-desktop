import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown, Plus, X } from 'lucide-react'
import { isBuiltInTicker } from '../lib/tickers'
import { useT } from '../hooks/useT'
import TickerLogo from './TickerLogo'

/* Symbol combobox: search the known tickers, or type a new one and add it.
 * Shared by the trade modal and the plan form. */

const MAX_VISIBLE_TICKERS = 120

export default function TickerPicker({
  value,
  onChange,
  tickers,
  onRemove,
  locked = false,
}: {
  value: string
  onChange: (v: string) => void
  tickers: string[]
  onRemove: (sym: string) => void
  locked?: boolean
}) {
  const { t: tr } = useT()
  const [open, setOpen] = useState(false)
  const [filter, setFilter] = useState('')
  const triggerRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (popoverRef.current?.contains(e.target as Node)) return
      if (triggerRef.current?.contains(e.target as Node)) return
      setOpen(false)
      setFilter('')
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        setFilter('')
      }
    }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  const normalized = filter.trim().toUpperCase()
  const filtered = normalized ? tickers.filter((t) => t.includes(normalized)) : tickers
  const visibleTickers = filtered.slice(0, MAX_VISIBLE_TICKERS)
  const hasExact = tickers.includes(normalized)
  const showAddCustom = !locked && normalized.length > 0 && !hasExact

  const select = (v: string) => {
    onChange(v)
    setOpen(false)
    setFilter('')
  }

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          if (open) setFilter('')
          setOpen((current) => !current)
        }}
        className={[
          'flex h-10 w-full items-center justify-between gap-2 rounded-lg border bg-[rgb(var(--overlay)/0.02)] px-3 text-left transition-colors',
          'font-mono text-[14px] text-ink-50',
          open ? 'border-accent-dim bg-[rgb(var(--overlay)/0.04)]' : 'border-[rgb(var(--overlay)/0.08)] hover:bg-[rgb(var(--overlay)/0.04)]',
        ].join(' ')}
      >
        {value ? (
          <span className="truncate font-medium tracking-wide">{value}</span>
        ) : (
          <span className="font-sans text-[13px] text-ink-100">{tr('atm.selectPair')}</span>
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
            className="absolute left-0 top-[calc(100%+8px)] z-[90] w-[300px] max-w-[88vw] overflow-hidden rounded-xl border border-[rgb(var(--overlay)/0.08)] bg-ink-800/97 shadow-[0_24px_70px_-24px_rgba(0,0,0,0.8)] backdrop-blur-xl"
            style={{ transformOrigin: 'top left' }}
          >
            <div className="border-b border-[rgb(var(--overlay)/0.06)] p-2.5">
              <div className="mb-2 flex items-center justify-between px-1">
                <span className="text-[10px] uppercase tracking-[0.18em] text-ink-100">{tr('atm.pair')}</span>
                <span className="text-[10px] text-ink-100">{tickers.length}</span>
              </div>
              <input
                autoFocus
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    if (filtered.length > 0) select(filtered[0])
                    else if (showAddCustom) select(normalized)
                  }
                }}
                placeholder={tr('atm.searchOrType')}
                className="w-full rounded-lg bg-[rgb(var(--overlay)/0.04)] px-3 py-2 font-mono text-[13px] text-ink-50 placeholder:font-sans placeholder:text-ink-400 focus:bg-[rgb(var(--overlay)/0.06)] focus:outline-none"
              />
            </div>

            <div className="max-h-[280px] overflow-y-auto p-1.5">
              {filtered.length === 0 && !showAddCustom && (
                <div className="px-3 py-5 text-center text-[12px] text-ink-100">{tr('atm.nothingFound')}</div>
              )}

              <div className="grid grid-cols-2 gap-1">
                {visibleTickers.map((t) => {
                  const builtIn = isBuiltInTicker(t)
                  const isActive = t === value
                  return (
                    <div
                      key={t}
                      className={[
                        'group flex items-center justify-between rounded-lg transition-colors',
                        isActive ? 'bg-accent-soft' : 'hover:bg-[rgb(var(--overlay)/0.05)]',
                      ].join(' ')}
                    >
                      <button
                        type="button"
                        onClick={() => select(t)}
                        className="flex min-w-0 flex-1 items-center gap-2 px-2.5 py-2 text-left"
                      >
                        <TickerLogo symbol={t} size={18} />
                        <span className={['min-w-0 truncate font-mono text-[12px] tracking-wide', isActive ? 'text-accent' : 'text-ink-100'].join(' ')}>
                          {t}
                        </span>
                      </button>
                      {!builtIn && !locked && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            onRemove(t)
                          }}
                          className="mr-1.5 flex h-5 w-5 items-center justify-center rounded text-ink-100 opacity-0 transition-all hover:bg-down/15 hover:text-down group-hover:opacity-100"
                          aria-label={tr('atm.removeTicker', { sym: t })}
                          title={tr('atm.removeFromSuggestions')}
                        >
                          <X size={11} strokeWidth={2.5} />
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>

              {filtered.length > visibleTickers.length && (
                <div className="px-3 py-2 text-center text-[10.5px] text-ink-100">
                  {tr('atm.moreResults', { count: filtered.length - visibleTickers.length })}
                </div>
              )}

              {showAddCustom && (
                <button
                  type="button"
                  onClick={() => select(normalized)}
                  className="mt-1.5 flex w-full items-center gap-2 rounded-lg border-t border-[rgb(var(--overlay)/0.06)] px-3 py-2.5 text-left text-[12.5px] text-accent transition-colors hover:bg-accent-soft"
                >
                  <Plus size={13} strokeWidth={2.25} />
                  <span>{tr('common.add')}</span>
                  <span className="font-mono">«{normalized}»</span>
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
