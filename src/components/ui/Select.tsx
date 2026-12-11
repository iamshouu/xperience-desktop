import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown } from 'lucide-react'

export interface SelectOption {
  value: string
  label: string
}

const VIEWPORT_GUTTER = 8
const MENU_GAP = 6
const MENU_MIN_WIDTH = 180
const MENU_MAX_HEIGHT = 280

type MenuPosition = {
  left: number
  maxHeight: number
  placement: 'down' | 'up'
  top: number
  width: number
}

export default function Select({
  options,
  value,
  onChange,
  ariaLabel,
  className,
  disabled = false,
}: {
  options: SelectOption[]
  value: string
  onChange: (next: string) => void
  ariaLabel: string
  className?: string
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [menuPosition, setMenuPosition] = useState<MenuPosition>({
    left: VIEWPORT_GUTTER,
    maxHeight: MENU_MAX_HEIGHT,
    placement: 'down',
    top: VIEWPORT_GUTTER,
    width: MENU_MIN_WIDTH,
  })
  const current = options.find((o) => o.value === value)
  const selectedIndex = Math.max(0, options.findIndex((o) => o.value === value))

  const recomputePosition = useCallback(() => {
    const trigger = triggerRef.current
    if (!trigger) return

    const rect = trigger.getBoundingClientRect()
    const viewportWidth = document.documentElement.clientWidth
    const viewportHeight = window.innerHeight
    const width = Math.min(
      Math.max(rect.width, MENU_MIN_WIDTH),
      Math.max(0, viewportWidth - VIEWPORT_GUTTER * 2),
    )
    const left = Math.max(
      VIEWPORT_GUTTER,
      Math.min(rect.left, viewportWidth - width - VIEWPORT_GUTTER),
    )
    const measuredHeight = Math.min(
      menuRef.current?.scrollHeight ?? MENU_MAX_HEIGHT,
      MENU_MAX_HEIGHT,
    )
    const availableBelow = Math.max(
      0,
      viewportHeight - rect.bottom - MENU_GAP - VIEWPORT_GUTTER,
    )
    const availableAbove = Math.max(0, rect.top - MENU_GAP - VIEWPORT_GUTTER)
    const placement: MenuPosition['placement'] =
      availableBelow >= Math.min(measuredHeight, 160) || availableBelow >= availableAbove
        ? 'down'
        : 'up'
    const availableHeight = placement === 'down' ? availableBelow : availableAbove
    const maxHeight = Math.max(0, Math.min(MENU_MAX_HEIGHT, availableHeight))
    const renderedHeight = Math.min(measuredHeight, maxHeight)
    const desiredTop =
      placement === 'down'
        ? rect.bottom + MENU_GAP
        : rect.top - renderedHeight - MENU_GAP
    const top = Math.max(
      VIEWPORT_GUTTER,
      Math.min(desiredTop, viewportHeight - renderedHeight - VIEWPORT_GUTTER),
    )

    setMenuPosition((previous) => {
      const next = { left, maxHeight, placement, top, width }
      return Object.entries(next).every(
        ([key, nextValue]) => previous[key as keyof MenuPosition] === nextValue,
      )
        ? previous
        : next
    })
  }, [])

  useLayoutEffect(() => {
    if (open) recomputePosition()
  }, [open, recomputePosition])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (rootRef.current?.contains(e.target as Node)) return
      if (menuRef.current?.contains(e.target as Node)) return
      setOpen(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('resize', recomputePosition)
    window.addEventListener('scroll', recomputePosition, true)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('resize', recomputePosition)
      window.removeEventListener('scroll', recomputePosition, true)
    }
  }, [open, recomputePosition])

  const menu = open ? (
    <div
      ref={menuRef}
      role="listbox"
      aria-label={ariaLabel}
      className="fixed z-[95] isolate overflow-y-auto overscroll-contain rounded-lg border border-[rgb(var(--overlay)/0.10)] bg-[var(--color-popover)] p-1 shadow-[0_20px_50px_-20px_rgba(0,0,0,0.6)]"
      style={{
        left: menuPosition.left,
        top: menuPosition.top,
        width: menuPosition.width,
        maxHeight: menuPosition.maxHeight,
        transformOrigin: menuPosition.placement === 'up' ? 'bottom' : 'top',
      }}
    >
      {options.map((o, i) => (
        <button
          key={o.value}
          type="button"
          role="option"
          aria-selected={o.value === value}
          onMouseEnter={() => setActive(i)}
          onClick={() => {
            onChange(o.value)
            setOpen(false)
            triggerRef.current?.focus()
          }}
          className={[
            'flex w-full items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-left text-[12.5px] transition-colors',
            o.value === value || i === active ? 'bg-secondary text-secondary-foreground' : 'text-ink-100 hover:bg-accent-soft',
          ].join(' ')}
        >
          <span className="truncate">{o.label}</span>
          {o.value === value && <Check size={13} className="shrink-0 text-accent" />}
        </button>
      ))}
    </div>
  ) : null

  return (
    <div ref={rootRef} className={['relative', className].filter(Boolean).join(' ')}>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => {
          if (open) {
            setOpen(false)
          } else {
            setActive(selectedIndex)
            setOpen(true)
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            if (!open) {
              setActive(selectedIndex)
              setOpen(true)
            }
            else setActive((a) => Math.min(options.length - 1, a + 1))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            if (open) setActive((a) => Math.max(0, a - 1))
          } else if (e.key === 'Enter' && open) {
            e.preventDefault()
            const option = options[active]
            if (option) onChange(option.value)
            setOpen(false)
          } else if (e.key === 'Escape') {
            setOpen(false)
          }
        }}
        className="xp-control flex h-9 w-full items-center justify-between gap-2 rounded-full border border-[rgb(var(--overlay)/0.08)] bg-[rgb(var(--overlay)/0.02)] px-3 text-[13px] text-ink-50 transition-colors hover:bg-[rgb(var(--overlay)/0.04)] focus:border-accent-dim focus:outline-none disabled:cursor-not-allowed disabled:opacity-45"
      >
        <span className="truncate">{current?.label ?? value}</span>
        <ChevronDown
          size={14}
          className={['shrink-0 text-ink-100 transition-transform', open ? 'rotate-180' : ''].join(' ')}
        />
      </button>
      {typeof document !== 'undefined' ? createPortal(menu, document.body) : menu}
    </div>
  )
}
