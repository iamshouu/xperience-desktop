import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { X } from 'lucide-react'
import { useFocusTrap } from '../hooks/useFocusTrap'

export interface InfoSection {
  heading: string
  body: string
}

export default function MetricInfoModal({
  title,
  sections,
  ariaLabel,
}: {
  title: string
  sections: InfoSection[]
  ariaLabel?: string
}) {
  const [open, setOpen] = useState(false)
  const dialogRef = useRef<HTMLDivElement>(null)
  useFocusTrap(dialogRef, open)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={ariaLabel ?? title}
        className="flex h-4 w-4 items-center justify-center rounded-full text-ink-100 transition-colors hover:text-ink-100 focus:outline-none focus-visible:text-ink-100"
      >
        <svg viewBox="0 0 14 14" width="13.5" height="13.5" fill="none" aria-hidden>
          <circle cx="7" cy="7" r="6.2" stroke="currentColor" strokeWidth="1.1" />
          <circle cx="7" cy="4.4" r="0.95" fill="currentColor" />
          <path d="M7 6.6v3.6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      </button>

      {createPortal(
        <AnimatePresence>
          {open && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 z-[80] flex items-center justify-center p-4"
              onClick={() => setOpen(false)}
              role="dialog"
              aria-modal="true"
            >
              <div className="absolute inset-0 bg-black/55 backdrop-blur-[2px]" />
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: 6 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                ref={dialogRef}
                onClick={(e) => e.stopPropagation()}
                className="relative w-[min(460px,92vw)] rounded-2xl border border-[rgb(var(--overlay)/0.12)] bg-[var(--color-popover)] p-6 shadow-[0_32px_80px_-24px_rgba(0,0,0,0.85)]"
              >
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-[17px] font-semibold tracking-[-0.01em] text-ink-50">{title}</h3>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    aria-label="Close"
                    className="-mr-1.5 -mt-1.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.07)] hover:text-ink-50"
                  >
                    <X size={15} />
                  </button>
                </div>
                <div className="mt-5 space-y-4">
                  {sections.map((s, i) => (
                    <div key={i} className={i > 0 ? 'border-t border-[rgb(var(--overlay)/0.07)] pt-4' : ''}>
                      <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-100">{s.heading}</div>
                      <p className="mt-1.5 text-[13px] leading-relaxed text-ink-100">{s.body}</p>
                    </div>
                  ))}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  )
}
