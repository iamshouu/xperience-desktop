import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { AlertTriangle, Trash2 } from 'lucide-react'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'
import { useT } from '../hooks/useT'
import { useFocusTrap } from '../hooks/useFocusTrap'

interface Props {
  open: boolean
  title: string
  message?: string
  confirmLabel?: string
  cancelLabel?: string
  tone?: 'danger' | 'default'
  requireText?: string
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  tone = 'default',
  requireText,
  busy = false,
  onConfirm,
  onCancel,
}: Props) {
  const { t } = useT()
  const dialogRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const descriptionId = useId()
  const shouldReduceMotion = useReducedMotion()
  useBodyScrollLock(open)
  useFocusTrap(dialogRef, open)
  const confirmText = confirmLabel ?? t('common.confirm')
  const cancelText = cancelLabel ?? t('common.cancel')
  const [typed, setTyped] = useState('')
  const gated = busy || (!!requireText && typed.trim() !== requireText)
  const cancelDialog = useCallback(() => {
    if (busy) return
    setTyped('')
    onCancel()
  }, [busy, onCancel])
  const confirmDialog = useCallback(() => {
    if (gated) return
    setTyped('')
    onConfirm()
  }, [gated, onConfirm])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (busy) return
      if (e.key === 'Escape') cancelDialog()
      if (e.key === 'Enter' && requireText && e.target instanceof HTMLInputElement && !gated && !e.repeat) {
        e.preventDefault()
        confirmDialog()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, cancelDialog, confirmDialog, gated, open, requireText])

  const isDanger = tone === 'danger'
  const confirmCls = isDanger
    ? 'border border-down/35 bg-down/15 text-down hover:bg-down/25 focus-visible:ring-down/35'
    : 'bg-ink-50 text-ink-950 hover:bg-white focus-visible:ring-[rgb(var(--overlay)/0.35)]'

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="confirm-backdrop"
            initial={shouldReduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.18 }}
            onClick={cancelDialog}
            className="fixed inset-0 z-[65] bg-black/70 backdrop-blur-md"
          />
          <div className="pointer-events-none fixed inset-0 z-[70] flex items-center justify-center px-4">
            <motion.div
              key="confirm-modal"
              ref={dialogRef}
              role="alertdialog"
              aria-modal="true"
              aria-labelledby={titleId}
              aria-describedby={message ? descriptionId : undefined}
              aria-busy={busy || undefined}
              initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 8 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-auto relative w-full max-w-[400px] overflow-hidden rounded-2xl border border-[rgb(var(--overlay)/0.1)] bg-[var(--color-popover)] p-6 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.85)]"
            >
              <div
                className={[
                  'pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent to-transparent',
                  isDanger ? 'via-down/50' : 'via-[rgb(var(--overlay)/0.18)]',
                ].join(' ')}
              />

              <div className="relative">
                <div
                  className={[
                    'mb-4 flex h-10 w-10 items-center justify-center rounded-xl border',
                    isDanger
                      ? 'border-down/25 bg-down/[0.08] text-down'
                      : 'border-[rgb(var(--overlay)/0.1)] bg-[rgb(var(--overlay)/0.03)] text-ink-100',
                  ].join(' ')}
                >
                  {isDanger
                    ? <Trash2 size={17} strokeWidth={1.75} />
                    : <AlertTriangle size={17} strokeWidth={1.75} />}
                </div>

                <h3 id={titleId} className="text-[17px] font-semibold leading-tight tracking-tight text-ink-50">
                  {title}
                </h3>
                {message && (
                  <p id={descriptionId} className="mt-2 text-[13px] leading-relaxed text-ink-100">
                    {message}
                  </p>
                )}
                {requireText && (
                  <input
                    data-dialog-initial-focus="true"
                    disabled={busy}
                    value={typed}
                    onChange={(e) => setTyped(e.target.value)}
                    placeholder={requireText}
                    aria-label={t('settings.danger.typeToConfirm', { word: requireText })}
                    className="mt-4 w-full rounded-lg border border-[rgb(var(--overlay)/0.12)] bg-[rgb(var(--overlay)/0.03)] px-3 py-2.5 font-mono text-[13px] text-ink-50 placeholder:text-ink-500 transition-colors focus:border-down/50 focus:outline-none focus:ring-2 focus:ring-down/15"
                  />
                )}

                <div className="mt-6 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={cancelDialog}
                    disabled={busy}
                    className="inline-flex h-9 items-center rounded-lg border border-[rgb(var(--overlay)/0.1)] bg-[rgb(var(--overlay)/0.02)] px-4 text-[13px] text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.06)] hover:text-ink-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--overlay)/0.25)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-popover)] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {cancelText}
                  </button>
                  <button
                    type="button"
                    onClick={confirmDialog}
                    disabled={gated}
                    data-dialog-initial-focus={!requireText ? 'true' : undefined}
                    className={[
                      'inline-flex h-9 items-center rounded-lg px-4 text-[13px] font-medium transition-all active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-popover)] disabled:cursor-not-allowed disabled:opacity-40',
                      confirmCls,
                    ].join(' ')}
                  >
                    {confirmText}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  )
}
