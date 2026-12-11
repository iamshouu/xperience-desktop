import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown, Plus, X } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { discardLegacyHistory, forget, getHistory, remember } from '../lib/history'

interface Props {
  historyKey: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  // Extra suggestions from a synced source (e.g. setups already used on trades),
  // so the dropdown isn't limited to this device's local history.
  extra?: string[]
}

export default function TagInput({ historyKey, value, onChange, placeholder, extra }: Props) {
  const { user } = useAuth()
  const historyOwnerId = user?.uid ?? null
  const [open, setOpen] = useState(false)
  const [, setHistoryRevision] = useState(0)
  const history = getHistory(historyKey, historyOwnerId)
  const wrapRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const commit = useCallback(() => {
    const v = value.trim()
    if (v) {
      remember(historyKey, v, historyOwnerId)
      setHistoryRevision((revision) => revision + 1)
    }
  }, [historyKey, historyOwnerId, value])

  const commitAndClose = useCallback(() => {
    commit()
    setOpen(false)
  }, [commit])

  useEffect(() => {
    // Legacy entries cannot be attributed safely, so never migrate them into
    // whichever account happens to sign in first after this change.
    discardLegacyHistory(historyKey)
  }, [historyKey])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) commitAndClose()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') commitAndClose()
    }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [commitAndClose, open])

  const suggestions = (() => {
    const seen = new Set<string>()
    const out: string[] = []
    for (const v of [...history, ...(extra ?? [])]) {
      const k = v.trim().toLowerCase()
      if (v.trim() && !seen.has(k)) { seen.add(k); out.push(v) }
    }
    return out
  })()
  const q = value.trim().toLowerCase()
  const matches = q ? suggestions.filter((h) => h.toLowerCase().includes(q) && h.toLowerCase() !== q) : suggestions
  const showAdd = q.length > 0 && !suggestions.some((h) => h.toLowerCase() === q)

  const pick = (v: string) => {
    onChange(v)
    remember(historyKey, v, historyOwnerId)
    setHistoryRevision((revision) => revision + 1)
    setOpen(false)
  }

  const removeItem = (v: string) => {
    forget(historyKey, v, historyOwnerId)
    setHistoryRevision((revision) => revision + 1)
  }

  return (
    <div ref={wrapRef} className="relative">
      <div
        className={[
          'flex h-10 items-center rounded-lg border bg-[rgb(var(--overlay)/0.02)] pl-3 pr-1 transition-colors',
          open ? 'border-accent-dim bg-[rgb(var(--overlay)/0.04)]' : 'border-[rgb(var(--overlay)/0.08)]',
        ].join(' ')}
      >
        <input
          ref={inputRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              commitAndClose()
            }
          }}
          placeholder={placeholder}
          className="h-full flex-1 bg-transparent text-[13px] text-ink-50 placeholder:text-ink-400 focus:outline-none"
        />
        <button
          type="button"
          onClick={() => (open ? commitAndClose() : (setOpen(true), inputRef.current?.focus()))}
          className="flex h-7 w-7 items-center justify-center rounded-md text-ink-100 hover:text-ink-100"
          tabIndex={-1}
          aria-label="History"
        >
          <ChevronDown size={14} className={open ? 'rotate-180 transition-transform' : 'transition-transform'} />
        </button>
      </div>

      <AnimatePresence>
        {open && (matches.length > 0 || showAdd) && (
          <motion.div
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
            className="absolute left-0 right-0 top-[calc(100%+6px)] z-[90] max-h-[220px] overflow-y-auto rounded-lg border border-[rgb(var(--overlay)/0.08)] bg-ink-800/97 p-1 shadow-[0_20px_60px_-20px_rgba(0,0,0,0.7)] backdrop-blur-xl"
            style={{ transformOrigin: 'top center' }}
          >
            {showAdd && (
              <button
                type="button"
                onClick={commitAndClose}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[12.5px] text-accent transition-colors hover:bg-accent-soft"
              >
                <Plus size={13} strokeWidth={2.25} />
                Use “{value.trim()}”
              </button>
            )}
            {matches.map((h) => (
              <div key={h} className="group flex items-center rounded-md transition-colors hover:bg-[rgb(var(--overlay)/0.04)]">
                <button
                  type="button"
                  onClick={() => pick(h)}
                  className="flex-1 truncate px-2.5 py-2 text-left text-[12.5px] text-ink-100"
                >
                  {h}
                </button>
                {history.some((x) => x.toLowerCase() === h.toLowerCase()) && (
                  <button
                    type="button"
                    onClick={() => removeItem(h)}
                    className="mr-1 flex h-5 w-5 shrink-0 items-center justify-center rounded text-ink-100 opacity-0 transition-all hover:bg-down/15 hover:text-down group-hover:opacity-100"
                    aria-label={`Forget ${h}`}
                  >
                    <X size={11} strokeWidth={2.5} />
                  </button>
                )}
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
