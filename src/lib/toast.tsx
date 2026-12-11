import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { X, AlertTriangle, CheckCircle2, Info } from 'lucide-react'

export type ToastTone = 'info' | 'error' | 'success'

export interface ToastAction {
  label: string
  href?: string
  onClick?: () => void
}

export interface ToastItem {
  id: string
  message: string
  tone: ToastTone
  action?: ToastAction
  duration: number
}

export interface ToastOptions {
  id?: string
  tone?: ToastTone
  action?: ToastAction
  duration?: number
}

type Listener = (items: ToastItem[]) => void
let _items: ToastItem[] = []
const _listeners = new Set<Listener>()
let _seq = 0

function emit() {
  for (const l of _listeners) l(_items)
}

function push(message: string, opts: ToastOptions = {}): string {
  const id = opts.id ?? `toast-${++_seq}`
  const item: ToastItem = {
    id,
    message,
    tone: opts.tone ?? 'info',
    action: opts.action,
    duration: opts.duration ?? 5000,
  }
  const i = _items.findIndex((t) => t.id === id)
  if (i >= 0) _items = _items.map((t) => (t.id === id ? item : t))
  else _items = [..._items, item]
  emit()
  return id
}

function dismiss(id: string) {
  _items = _items.filter((t) => t.id !== id)
  emit()
}

export const toast = Object.assign(push, {
  error: (m: string, o: ToastOptions = {}) => push(m, { ...o, tone: 'error' }),
  success: (m: string, o: ToastOptions = {}) => push(m, { ...o, tone: 'success' }),
  info: (m: string, o: ToastOptions = {}) => push(m, { ...o, tone: 'info' }),
  dismiss,
})

const TONE_ICON = { info: Info, error: AlertTriangle, success: CheckCircle2 } as const
const TONE_ACCENT: Record<ToastTone, string> = {
  info: 'text-ink-100',
  error: 'text-down',
  success: 'text-up',
}
const TONE_BORDER: Record<ToastTone, string> = {
  info: 'border-[rgb(var(--overlay)/0.12)]',
  error: 'border-down/40',
  success: 'border-up/40',
}

function ToastRow({ item }: { item: ToastItem }) {
  useEffect(() => {
    if (item.duration <= 0) return
    const id = setTimeout(() => dismiss(item.id), item.duration)
    return () => clearTimeout(id)
  }, [item.id, item.duration])

  const Icon = TONE_ICON[item.tone]
  const action = item.action
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 16, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 10, scale: 0.97 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      className={[
        'pointer-events-auto flex w-[min(92vw,400px)] items-start gap-3 rounded-lg border bg-[var(--color-card)] px-4 py-3 shadow-[0_24px_60px_-25px_rgba(0,0,0,0.7)]',
        TONE_BORDER[item.tone],
      ].join(' ')}
      role="status"
    >
      <Icon size={16} className={['mt-0.5 shrink-0', TONE_ACCENT[item.tone]].join(' ')} />
      <div className="min-w-0 flex-1">
        <p className="text-[13px] leading-snug text-ink-100">{item.message}</p>
        {action &&
          (action.href ? (
            <a
              href={action.href}
              target={action.href.startsWith('/') ? undefined : '_blank'}
              rel="noreferrer noopener"
              onClick={() => dismiss(item.id)}
              className="mt-1.5 inline-block text-[12.5px] font-medium text-accent transition-colors hover:text-accent-bright"
            >
              {action.label}
            </a>
          ) : (
            <button
              type="button"
              onClick={() => {
                action.onClick?.()
                dismiss(item.id)
              }}
              className="mt-1.5 inline-block text-[12.5px] font-medium text-accent transition-colors hover:text-accent-bright"
            >
              {action.label}
            </button>
          ))}
      </div>
      <button
        type="button"
        onClick={() => dismiss(item.id)}
        aria-label="Close"
        className="-mr-1 -mt-0.5 shrink-0 rounded-md p-1 text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.06)] hover:text-ink-100"
      >
        <X size={14} />
      </button>
    </motion.div>
  )
}

export function Toaster() {
  const [list, setList] = useState<ToastItem[]>(_items)
  useEffect(() => {
    const l: Listener = (next) => setList([...next])
    _listeners.add(l)
    setList([..._items])
    return () => {
      _listeners.delete(l)
    }
  }, [])

  if (typeof document === 'undefined') return null
  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[120] flex flex-col items-center gap-2 p-4 sm:items-end sm:p-6">
      <AnimatePresence initial={false}>
        {list.map((item) => (
          <ToastRow key={item.id} item={item} />
        ))}
      </AnimatePresence>
    </div>,
    document.body,
  )
}
