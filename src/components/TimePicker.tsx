import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { Clock } from 'lucide-react'

interface Props {
  value: string
  onChange: (v: string) => void
  className?: string
}

const PANEL_WIDTH = 180
const PANEL_HEIGHT = 268

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'))
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'))

function parse(value: string): { hh: string | null; mm: string | null } {
  const m = /^(\d{1,2}):(\d{1,2})$/.exec(value.trim())
  if (!m) return { hh: null, mm: null }
  return { hh: m[1].padStart(2, '0'), mm: m[2].padStart(2, '0') }
}

export default function TimePicker({ value, onChange, className }: Props) {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const hourColRef = useRef<HTMLDivElement>(null)
  const minColRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number; placement: 'down' | 'up' }>({
    left: 0,
    top: 0,
    placement: 'down',
  })

  const { hh, mm } = parse(value)

  const recompute = () => {
    const trig = triggerRef.current
    if (!trig) return
    const rect = trig.getBoundingClientRect()
    const spaceBelow = window.innerHeight - rect.bottom
    const placement: 'down' | 'up' =
      spaceBelow < PANEL_HEIGHT + 16 && rect.top > spaceBelow ? 'up' : 'down'
    const left = Math.max(8, Math.min(window.innerWidth - PANEL_WIDTH - 8, rect.left))
    const top = placement === 'down' ? rect.bottom + 6 : rect.top - PANEL_HEIGHT - 6
    setPos({ left, top, placement })
  }

  useLayoutEffect(() => {
    if (open) recompute()
  }, [open])

  useEffect(() => {
    if (!open) return
    const scrollSel = (col: HTMLDivElement | null) => {
      const sel = col?.querySelector('[data-selected="true"]') as HTMLElement | null
      if (sel) sel.scrollIntoView({ block: 'center' })
    }
    requestAnimationFrame(() => {
      scrollSel(hourColRef.current)
      scrollSel(minColRef.current)
    })
  }, [open])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (panelRef.current?.contains(e.target as Node)) return
      if (triggerRef.current?.contains(e.target as Node)) return
      setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', recompute)
    window.addEventListener('scroll', recompute, true)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', recompute)
      window.removeEventListener('scroll', recompute, true)
    }
  }, [open])

  const pickHour = (h: string) => onChange(`${h}:${mm ?? '00'}`)
  const pickMinute = (m: string) => onChange(`${hh ?? '00'}:${m}`)
  const setNow = () => {
    const d = new Date()
    onChange(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`)
    setOpen(false)
  }
  const clear = () => {
    onChange('')
    setOpen(false)
  }

  const panel = (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={panelRef}
          initial={{ opacity: 0, y: pos.placement === 'down' ? -6 : 6, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: pos.placement === 'down' ? -6 : 6, scale: 0.98 }}
          transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
          className="fixed z-[95] overflow-hidden rounded-xl border border-[rgb(var(--overlay)/0.08)] bg-ink-800/97 shadow-[0_24px_70px_-24px_rgba(0,0,0,0.85)] backdrop-blur-xl"
          style={{ left: pos.left, top: pos.top, width: PANEL_WIDTH }}
        >
          <div className="grid grid-cols-2 border-b border-[rgb(var(--overlay)/0.06)] text-center text-[10px] uppercase tracking-[0.18em] text-ink-100">
            <span className="py-2">Hour</span>
            <span className="border-l border-[rgb(var(--overlay)/0.06)] py-2">Min</span>
          </div>
          <div className="grid grid-cols-2">
            <div ref={hourColRef} className="max-h-[180px] overflow-y-auto p-1">
              {HOURS.map((h) => {
                const active = h === hh
                return (
                  <button
                    key={h}
                    type="button"
                    data-selected={active}
                    onClick={() => pickHour(h)}
                    className={[
                      'flex h-8 w-full items-center justify-center rounded-md font-mono text-[13px] transition-colors',
                      active ? 'bg-ink-50 text-ink-950 font-medium' : 'text-ink-100 hover:bg-[rgb(var(--overlay)/0.06)] hover:text-ink-50',
                    ].join(' ')}
                  >
                    {h}
                  </button>
                )
              })}
            </div>
            <div ref={minColRef} className="max-h-[180px] overflow-y-auto border-l border-[rgb(var(--overlay)/0.06)] p-1">
              {MINUTES.map((m) => {
                const active = m === mm
                return (
                  <button
                    key={m}
                    type="button"
                    data-selected={active}
                    onClick={() => pickMinute(m)}
                    className={[
                      'flex h-8 w-full items-center justify-center rounded-md font-mono text-[13px] transition-colors',
                      active ? 'bg-ink-50 text-ink-950 font-medium' : 'text-ink-100 hover:bg-[rgb(var(--overlay)/0.06)] hover:text-ink-50',
                    ].join(' ')}
                  >
                    {m}
                  </button>
                )
              })}
            </div>
          </div>
          <div className="flex items-center justify-between border-t border-[rgb(var(--overlay)/0.05)] px-2 py-2">
            <button
              type="button"
              onClick={setNow}
              className="rounded-md px-2 py-1 text-[11px] uppercase tracking-widest text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.04)] hover:text-ink-50"
            >
              Now
            </button>
            <button
              type="button"
              onClick={clear}
              className="rounded-md px-2 py-1 text-[11px] uppercase tracking-widest text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.04)] hover:text-ink-100"
            >
              Clear
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )

  return (
    <div className={['relative', className].filter(Boolean).join(' ')}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-[rgb(var(--overlay)/0.08)] bg-[rgb(var(--overlay)/0.02)] px-3 font-mono text-[13px] text-ink-50 transition-colors hover:bg-[rgb(var(--overlay)/0.04)] focus:border-accent-dim focus:outline-none"
        aria-expanded={open}
      >
        <span className={value ? 'text-ink-50' : 'text-ink-100'}>{value || '--:--'}</span>
        <Clock size={14} className="shrink-0 text-ink-100" />
      </button>

      {typeof document !== 'undefined' ? createPortal(panel, document.body) : panel}
    </div>
  )
}
