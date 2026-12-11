import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { CalendarRange, Check, ChevronDown } from 'lucide-react'
import { localeOf, type Lang } from '../../lib/i18n'
import type { AnalysisType } from '../../lib/analysisReview'

type AnalysisPeriodPickerProps = {
  type: AnalysisType
  value: string
  periods: string[]
  lang: Lang
  periodLabel: string
  typeLabel: string
  getLabel: (value: string) => string
  onChange: (value: string) => void
}

type PeriodGroup = {
  year: string
  values: string[]
}

function groupPeriods(periods: string[]): PeriodGroup[] {
  const groups = new Map<string, string[]>()
  periods.forEach((value) => {
    const year = value.slice(0, 4)
    const values = groups.get(year) ?? []
    values.push(value)
    groups.set(year, values)
  })
  return Array.from(groups, ([year, values]) => ({ year, values }))
}

function shortPeriodLabel(type: AnalysisType, value: string, lang: Lang) {
  if (type === 'quarter') return value.split('-Q')[1] ? `Q${value.split('-Q')[1]}` : value
  const [year, month] = value.split('-').map(Number)
  const label = new Intl.DateTimeFormat(localeOf(lang), { month: 'short' })
    .format(new Date(Date.UTC(year, month - 1, 1)))
  return label.replace(/\.$/, '')
}

export default function AnalysisPeriodPicker({
  type,
  value,
  periods,
  lang,
  periodLabel,
  typeLabel,
  getLabel,
  onChange,
}: AnalysisPeriodPickerProps) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const optionRefs = useRef(new Map<string, HTMLButtonElement>())
  const listboxId = useId()
  const reduceMotion = useReducedMotion()
  const groups = useMemo(() => groupPeriods(periods), [periods])

  useEffect(() => {
    if (!open) return

    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      setOpen(false)
      triggerRef.current?.focus()
    }
    const frame = window.requestAnimationFrame(() => optionRefs.current.get(value)?.focus())

    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      window.cancelAnimationFrame(frame)
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, value])

  const selectPeriod = (next: string) => {
    onChange(next)
    setOpen(false)
    window.requestAnimationFrame(() => triggerRef.current?.focus())
  }

  const moveFocus = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const activePeriod = (document.activeElement as HTMLElement | null)?.dataset.period
    const current = Math.max(0, periods.indexOf(activePeriod ?? value))
    const columns = 4
    let next: number

    if (event.key === 'ArrowRight') next = Math.min(periods.length - 1, current + 1)
    else if (event.key === 'ArrowLeft') next = Math.max(0, current - 1)
    else if (event.key === 'ArrowDown') next = Math.min(periods.length - 1, current + columns)
    else if (event.key === 'ArrowUp') next = Math.max(0, current - columns)
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = periods.length - 1
    else return

    event.preventDefault()
    optionRefs.current.get(periods[next])?.focus()
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-label={`${periodLabel}: ${getLabel(value)}`}
        onClick={() => setOpen((current) => !current)}
        className={[
          'group inline-flex min-h-11 min-w-[184px] items-center gap-3 rounded-lg border px-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45',
          open
            ? 'border-accent/55 bg-[rgb(var(--overlay)/0.045)]'
            : 'border-[rgb(var(--overlay)/0.1)] bg-[rgb(var(--overlay)/0.02)] hover:border-[rgb(var(--overlay)/0.2)] hover:bg-[rgb(var(--overlay)/0.04)]',
        ].join(' ')}
      >
        <CalendarRange size={15} className="shrink-0 text-ink-100 transition-colors group-hover:text-ink-50" aria-hidden />
        <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-ink-50">{getLabel(value)}</span>
        <ChevronDown
          size={14}
          aria-hidden
          className={['shrink-0 text-ink-100 transition-transform duration-200', open ? 'rotate-180' : ''].join(' ')}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: -6, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.99 }}
            transition={reduceMotion ? { duration: 0 } : { duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="absolute left-0 top-[calc(100%+8px)] z-50 w-[min(328px,calc(100vw-32px))] overflow-hidden rounded-xl border border-[rgb(var(--overlay)/0.12)] bg-[var(--color-popover)] shadow-[0_24px_70px_-24px_rgba(0,0,0,0.62)]"
          >
            <div className="flex items-center justify-between gap-4 border-b border-[rgb(var(--overlay)/0.08)] px-4 py-3">
              <span className="text-[12.5px] font-semibold text-ink-50">{periodLabel}</span>
              <span className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.13em] text-ink-100">{typeLabel}</span>
            </div>

            <div
              id={listboxId}
              role="listbox"
              aria-label={periodLabel}
              aria-activedescendant={`${listboxId}-${value}`}
              onKeyDown={moveFocus}
              className="max-h-[min(390px,60vh)] overflow-y-auto p-2.5"
            >
              {groups.map((group, groupIndex) => (
                <div
                  key={group.year}
                  className={groupIndex > 0 ? 'mt-2 border-t border-[rgb(var(--overlay)/0.07)] pt-2' : ''}
                >
                  <div className="px-1.5 pb-1.5 font-mono text-[10px] font-semibold tracking-[0.08em] text-ink-100">{group.year}</div>
                  <div className="grid grid-cols-4 gap-1">
                    {group.values.map((period) => {
                      const selected = value === period
                      return (
                        <button
                          key={period}
                          id={`${listboxId}-${period}`}
                          ref={(node) => {
                            if (node) optionRefs.current.set(period, node)
                            else optionRefs.current.delete(period)
                          }}
                          type="button"
                          role="option"
                          aria-selected={selected}
                          aria-label={getLabel(period)}
                          data-period={period}
                          tabIndex={selected ? 0 : -1}
                          onClick={() => selectPeriod(period)}
                          className={[
                            'relative inline-flex min-h-11 items-center justify-center rounded-lg px-2 text-[12px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50',
                            selected
                              ? 'bg-ink-50 text-ink-950 shadow-sm'
                              : 'text-ink-100 hover:bg-[rgb(var(--overlay)/0.06)] hover:text-ink-50',
                          ].join(' ')}
                        >
                          {shortPeriodLabel(type, period, lang)}
                          {selected && <Check size={10} strokeWidth={2.7} className="absolute right-1.5 top-1.5" aria-hidden />}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
