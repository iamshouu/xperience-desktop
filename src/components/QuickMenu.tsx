import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'

export interface QuickMenuOption<T> {
  value: T
  label: ReactNode
}

interface Props<T> {
  trigger: ReactNode
  triggerLabel?: string
  options: QuickMenuOption<T>[]
  current: T | null
  onSelect: (value: T) => void
  width?: number
  align?: 'left' | 'center' | 'right'
  disabled?: boolean
}

export default function QuickMenu<T>({
  trigger,
  triggerLabel,
  options,
  current,
  onSelect,
  width = 180,
  align = 'center',
  disabled = false,
}: Props<T>) {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number; placement: 'down' | 'up' }>({
    left: 0,
    top: 0,
    placement: 'down',
  })

  const estimatedHeight = Math.max(60, options.length * 36 + 10)

  const recompute = () => {
    const trig = triggerRef.current
    if (!trig) return
    const rect = trig.getBoundingClientRect()
    const spaceBelow = window.innerHeight - rect.bottom
    const spaceAbove = rect.top
    const placement: 'down' | 'up' =
      spaceBelow < estimatedHeight + 16 && spaceAbove > spaceBelow ? 'up' : 'down'

    let left = rect.left
    if (align === 'center') left = rect.left + rect.width / 2 - width / 2
    else if (align === 'right') left = rect.right - width
    left = Math.max(8, Math.min(window.innerWidth - width - 8, left))

    const top =
      placement === 'down' ? rect.bottom + 4 : rect.top - estimatedHeight - 4

    setPos({ left, top, placement })
  }

  useLayoutEffect(() => {
    if (open) recompute()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => {
    if (!open) return
    const focusFrame = window.requestAnimationFrame(() => {
      menuRef.current?.querySelector<HTMLButtonElement>('button')?.focus()
    })
    const onDown = (e: MouseEvent) => {
      if (menuRef.current?.contains(e.target as Node)) return
      if (triggerRef.current?.contains(e.target as Node)) return
      setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    const onScroll = () => recompute()
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', recompute)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      window.cancelAnimationFrame(focusFrame)
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', recompute)
      window.removeEventListener('scroll', onScroll, true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const menu = (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={menuRef}
          role="menu"
          onKeyDown={(event) => {
            if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
            event.preventDefault()
            const items = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])
            if (items.length === 0) return
            const currentIndex = Math.max(0, items.indexOf(document.activeElement as HTMLButtonElement))
            const nextIndex = event.key === 'Home'
              ? 0
              : event.key === 'End'
                ? items.length - 1
                : (currentIndex + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
            items[nextIndex]?.focus()
          }}
          initial={{
            opacity: 0,
            y: pos.placement === 'down' ? -6 : 6,
            scale: 0.96,
          }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{
            opacity: 0,
            y: pos.placement === 'down' ? -6 : 6,
            scale: 0.96,
          }}
          transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
          className="fixed z-[80] space-y-0.5 rounded-lg border border-[rgb(var(--overlay)/0.08)] bg-ink-800/95 p-1 shadow-[0_20px_60px_-20px_rgba(0,0,0,0.7)] backdrop-blur"
          style={{ left: pos.left, top: pos.top, width, minWidth: width }}
        >
          {options.map((o, i) => {
            const isActive =
              current != null &&
              ((current as unknown) === (o.value as unknown))
            return (
              <button
                key={i}
                type="button"
                role="menuitem"
                onClick={(e) => {
                  e.stopPropagation()
                  onSelect(o.value)
                  setOpen(false)
                  window.requestAnimationFrame(() => triggerRef.current?.focus())
                }}
                className={[
                  'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12px] transition-colors',
                  isActive ? 'bg-[rgb(var(--overlay)/0.06)]' : 'hover:bg-[rgb(var(--overlay)/0.04)]',
                ].join(' ')}
              >
                {o.label}
              </button>
            )
          })}
        </motion.div>
      )}
    </AnimatePresence>
  )

  return (
    <>
      <button
        ref={triggerRef}
        disabled={disabled}
        type="button"
        aria-label={triggerLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation()
          setOpen((v) => !v)
        }}
        className="inline-flex cursor-pointer items-center transition-transform hover:scale-[1.03] active:scale-[0.97]"
      >
        {trigger}
      </button>
      {typeof document !== 'undefined' ? createPortal(menu, document.body) : menu}
    </>
  )
}
