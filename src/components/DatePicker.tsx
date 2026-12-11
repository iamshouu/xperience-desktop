import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { Calendar as CalendarIcon, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'

interface Props {
  value: string
  onChange: (v: string) => void
  className?: string
  min?: string
  max?: string
  locale?: string
  labels?: Partial<DatePickerLabels>
}

type DatePickerLabels = {
  calendar: string
  clear: string
  nextMonth: string
  placeholder: string
  previousMonth: string
  backToCalendar: string
  selectYear: string
  today: string
  yearPickerTitle: string
}

const DEFAULT_LABELS: DatePickerLabels = {
  calendar: 'Calendar',
  clear: 'Clear',
  nextMonth: 'Next month',
  placeholder: 'Select date',
  previousMonth: 'Previous month',
  backToCalendar: 'Back to calendar',
  selectYear: 'Choose year',
  today: 'Today',
  yearPickerTitle: 'Select a year',
}

function parseIso(iso: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!match) return null
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  if (
    date.getFullYear() !== Number(match[1])
    || date.getMonth() !== Number(match[2]) - 1
    || date.getDate() !== Number(match[3])
  ) return null
  return date
}

function toIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function isSameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

const PANEL_WIDTH = 320
const PANEL_HEIGHT = 420

export default function DatePicker({
  value,
  onChange,
  className,
  min,
  max,
  locale = 'en-US',
  labels: labelOverrides,
}: Props) {
  const [open, setOpen] = useState(false)
  const [yearPickerOpen, setYearPickerOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const selectedYearRef = useRef<HTMLButtonElement>(null)
  const selected = useMemo(() => parseIso(value), [value])
  const labels = { ...DEFAULT_LABELS, ...labelOverrides }
  const [view, setView] = useState<Date>(() => {
    const initial = selected ?? parseIso(max || '') ?? new Date()
    return new Date(initial.getFullYear(), initial.getMonth(), 1)
  })
  const [pos, setPos] = useState<{ left: number; top: number; placement: 'down' | 'up' }>({
    left: 0,
    top: 0,
    placement: 'down',
  })

  const recompute = useCallback(() => {
    const trig = triggerRef.current
    if (!trig) return
    const rect = trig.getBoundingClientRect()
    const panelHeight = Math.min(
      panelRef.current?.getBoundingClientRect().height || PANEL_HEIGHT,
      Math.max(0, window.innerHeight - 16),
    )
    const spaceBelow = window.innerHeight - rect.bottom
    const placement: 'down' | 'up' =
      spaceBelow < panelHeight + 16 && rect.top > spaceBelow ? 'up' : 'down'
    let left = rect.left
    left = Math.max(8, Math.min(window.innerWidth - PANEL_WIDTH - 8, left))
    const desiredTop = placement === 'down' ? rect.bottom + 6 : rect.top - panelHeight - 6
    const top = Math.max(8, Math.min(window.innerHeight - panelHeight - 8, desiredTop))
    setPos({ left, top, placement })
  }, [])

  useLayoutEffect(() => {
    if (open) recompute()
  }, [open, recompute])

  useEffect(() => {
    if (yearPickerOpen) selectedYearRef.current?.scrollIntoView({ block: 'nearest' })
  }, [yearPickerOpen, view])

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
  }, [open, recompute])

  const cells = useMemo(() => {
    const year = view.getFullYear()
    const month = view.getMonth()
    const firstDow = (new Date(year, month, 1).getDay() + 6) % 7
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const out: ({ day: number; date: Date } | null)[] = []
    for (let i = 0; i < firstDow; i++) out.push(null)
    for (let d = 1; d <= daysInMonth; d++) out.push({ day: d, date: new Date(year, month, d) })
    while (out.length % 7 !== 0) out.push(null)
    return out
  }, [view])

  const weekdays = useMemo(() => {
    const formatter = new Intl.DateTimeFormat(locale, { weekday: 'short' })
    const monday = new Date(2024, 0, 1)
    return Array.from({ length: 7 }, (_, index) => {
      const day = new Date(monday)
      day.setDate(monday.getDate() + index)
      return formatter.format(day)
    })
  }, [locale])
  const today = new Date()
  const triggerLabel = selected
    ? new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(selected)
    : labels.placeholder
  const monthLabel = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(view)

  const yearRange = useMemo(() => {
    const minYear = min ? parseIso(min)?.getFullYear() : undefined
    const maxYear = max ? parseIso(max)?.getFullYear() : undefined
    if (minYear === undefined || maxYear === undefined || minYear > maxYear) return []
    return Array.from({ length: maxYear - minYear + 1 }, (_, index) => maxYear - index)
  }, [min, max])
  const previousMonthLastIso = toIso(new Date(view.getFullYear(), view.getMonth(), 0))
  const nextMonthFirstIso = toIso(new Date(view.getFullYear(), view.getMonth() + 1, 1))
  const previousDisabled = !!min && previousMonthLastIso < min
  const nextDisabled = !!max && nextMonthFirstIso > max
  const todayIso = toIso(today)
  const todayDisabled = (!!max && todayIso > max) || (!!min && todayIso < min)

  const stepMonth = (delta: number) => {
    setView((v) => new Date(v.getFullYear(), v.getMonth() + delta, 1))
  }
  const setToday = () => {
    onChange(toIso(today))
    setOpen(false)
  }
  const toggleCalendar = () => {
    if (!open) {
      const initial = selected ?? parseIso(max || '') ?? new Date()
      setView(new Date(initial.getFullYear(), initial.getMonth(), 1))
      setYearPickerOpen(false)
    }
    setOpen((current) => !current)
  }

  const panel = (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={panelRef}
          initial={{ opacity: 0, y: pos.placement === 'down' ? -6 : 6, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: pos.placement === 'down' ? -6 : 6, scale: 0.98 }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          aria-label={labels.calendar}
          className="fixed z-[95] isolate overflow-x-hidden overflow-y-auto rounded-lg border border-[rgb(var(--overlay)/0.14)] bg-[var(--color-popover)] p-4 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.72)]"
          role="dialog"
          style={{
            left: pos.left,
            top: pos.top,
            width: PANEL_WIDTH,
            maxHeight: 'calc(100dvh - 16px)',
            transformOrigin: pos.placement === 'up' ? 'bottom' : 'top',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            {yearPickerOpen ? (
              <>
                <button
                  type="button"
                  onClick={() => setYearPickerOpen(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-md text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.05)] hover:text-ink-50"
                  aria-label={labels.backToCalendar}
                >
                  <ChevronLeft size={15} />
                </button>
                <span className="text-[13px] font-semibold text-ink-100">{labels.yearPickerTitle}</span>
                <span className="h-8 w-8" aria-hidden="true" />
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => stepMonth(-1)}
                  disabled={previousDisabled}
                  className="flex h-8 w-8 items-center justify-center rounded-md text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.05)] hover:text-ink-50 disabled:pointer-events-none disabled:opacity-30"
                  aria-label={labels.previousMonth}
                >
                  <ChevronLeft size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => yearRange.length && setYearPickerOpen(true)}
                  disabled={!yearRange.length}
                  className="flex min-h-8 items-center gap-1 rounded-md px-2 text-[13px] font-semibold capitalize text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.05)] disabled:cursor-default"
                  aria-label={labels.selectYear}
                  aria-expanded={yearPickerOpen}
                >
                  {monthLabel}
                  {yearRange.length > 0 && <ChevronDown size={13} />}
                </button>
                <button
                  type="button"
                  onClick={() => stepMonth(1)}
                  disabled={nextDisabled}
                  className="flex h-8 w-8 items-center justify-center rounded-md text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.05)] hover:text-ink-50 disabled:pointer-events-none disabled:opacity-30"
                  aria-label={labels.nextMonth}
                >
                  <ChevronRight size={15} />
                </button>
              </>
            )}
          </div>

          {yearPickerOpen ? (
            <div
              className="mt-3 grid max-h-[276px] grid-cols-4 gap-2 overflow-y-auto pr-1"
              role="listbox"
              aria-label={labels.yearPickerTitle}
            >
              {yearRange.map((year) => (
                <button
                  key={year}
                  ref={year === view.getFullYear() ? selectedYearRef : undefined}
                  type="button"
                  role="option"
                  aria-selected={year === view.getFullYear()}
                  onClick={() => {
                    setView((current) => new Date(year, current.getMonth(), 1))
                    setYearPickerOpen(false)
                  }}
                  className={[
                    'flex h-9 items-center justify-center rounded-md text-[13px] tabular transition-colors',
                    year === view.getFullYear()
                      ? 'bg-ink-50 font-medium text-ink-950'
                      : 'text-ink-100 hover:bg-[rgb(var(--overlay)/0.06)] hover:text-ink-50',
                  ].join(' ')}
                >
                  {year}
                </button>
              ))}
            </div>
          ) : (
            <>
              <div className="mt-4 grid grid-cols-7 gap-1 text-center text-[10px] uppercase tracking-widest text-ink-100">
                {weekdays.map((d) => (
                  <span key={d} className="py-1">
                    {d}
                  </span>
                ))}
              </div>

              <div className="mt-1 grid grid-cols-7 gap-1">
                {cells.map((cell, i) => {
                  if (!cell) return <div key={i} className="h-9" />
                  const isSelected = selected ? isSameDay(cell.date, selected) : false
                  const isToday = isSameDay(cell.date, today)
                  const dateIso = toIso(cell.date)
                  const disabled = (!!max && dateIso > max) || (!!min && dateIso < min)
                  return (
                    <button
                      key={i}
                      type="button"
                      aria-label={new Intl.DateTimeFormat(locale, { dateStyle: 'long' }).format(cell.date)}
                      aria-pressed={isSelected}
                      disabled={disabled}
                      onClick={() => {
                        onChange(dateIso)
                        setOpen(false)
                      }}
                      className={[
                        'flex h-9 items-center justify-center rounded-md text-[13px] transition-colors',
                        disabled
                          ? 'cursor-not-allowed text-ink-100'
                          : isSelected
                            ? 'bg-ink-50 text-ink-950 font-medium hover:bg-white'
                            : isToday
                              ? 'border border-accent-dim/50 text-ink-50'
                              : 'text-ink-100 hover:bg-[rgb(var(--overlay)/0.06)] hover:text-ink-50',
                      ].join(' ')}
                    >
                      {cell.day}
                    </button>
                  )
                })}
              </div>
            </>
          )}

          <div className="mt-4 flex items-center justify-between gap-3 border-t border-[rgb(var(--overlay)/0.08)] pt-3">
            <span className="min-w-0 truncate text-[11.5px] text-ink-100">{triggerLabel}</span>
            <div className="flex shrink-0 items-center gap-1">
              {value && (
                <button
                  type="button"
                  onClick={() => {
                    onChange('')
                    setOpen(false)
                  }}
                  className="rounded-md px-2.5 py-1.5 text-[11.5px] font-medium text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.05)] hover:text-ink-50"
                >
                  {labels.clear}
                </button>
              )}
              <button
                type="button"
                onClick={setToday}
                disabled={todayDisabled}
                className="rounded-md px-2.5 py-1.5 text-[11.5px] font-medium text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.05)] hover:text-ink-50 disabled:pointer-events-none disabled:opacity-30"
              >
                {labels.today}
              </button>
            </div>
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
        onClick={toggleCalendar}
        className="flex h-10 w-full items-center gap-2 rounded-lg border border-[rgb(var(--overlay)/0.08)] bg-[rgb(var(--overlay)/0.02)] px-3 text-[13px] text-ink-50 transition-colors hover:bg-[rgb(var(--overlay)/0.04)] focus:border-accent-dim focus:outline-none"
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <CalendarIcon size={14} className="shrink-0 text-ink-100" />
        <span className="min-w-0 flex-1 truncate whitespace-nowrap text-left tabular">
          {triggerLabel}
        </span>
      </button>

      {typeof document !== 'undefined' ? createPortal(panel, document.body) : panel}
    </div>
  )
}
