import { isReadonlyDemo } from '../lib/demoSession'
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Check, X } from 'lucide-react'
import DatePicker from './DatePicker'
import { useT } from '../hooks/useT'
import { useFocusTrap } from '../hooks/useFocusTrap'
import { getTickers } from '../lib/tickers'
import { localDateKey } from '../lib/date'
import type { NewSetDraft } from '../lib/backtests'

interface Props {
  open: boolean
  onClose: () => void
  initialTitle?: string
  onCreate: (draft: NewSetDraft) => void
}

const today = () => localDateKey()

const fieldInput =
  'h-10 w-full rounded-lg border border-[rgb(var(--overlay)/0.10)] bg-[rgb(var(--overlay)/0.04)] px-3 font-mono text-[13px] text-ink-50 placeholder:text-ink-300 focus:border-accent-dim focus:outline-none'

export default function BacktestSetCreateModal({ open: requestedOpen, onClose, initialTitle = '', onCreate }: Props) {
  const open = requestedOpen && !isReadonlyDemo()
  const { t } = useT()
  const dialogRef = useRef<HTMLDivElement>(null)
  useFocusTrap(dialogRef, open)
  const [title, setTitle] = useState(initialTitle)
  const [assets, setAssets] = useState<string[]>([])
  const [assetInput, setAssetInput] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [balance, setBalance] = useState('10000')
  const [error, setError] = useState<string | null>(null)

  const suggestions = getTickers()
    .filter((s) => !assets.includes(s.toUpperCase()))
    .slice(0, 8)

  const firstRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    setTitle(initialTitle)
    setAssets([])
    setAssetInput('')
    setFrom('')
    setTo('')
    setBalance('10000')
    setError(null)
  }, [open, initialTitle])

  useEffect(() => {
    if (!open) return
    const onKey = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const addAsset = (raw: string) => {
    const s = raw.trim().toUpperCase()
    if (!s) return
    setAssets((prev) => (prev.includes(s) ? prev : [...prev, s]))
    setAssetInput('')
  }
  const removeAsset = (s: string) => setAssets((prev) => prev.filter((x) => x !== s))

  const onAssetKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      addAsset(assetInput)
    } else if (e.key === 'Backspace' && !assetInput && assets.length) {
      removeAsset(assets[assets.length - 1])
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim()) { setError(t('bt.create.errName')); return }
    if (assets.length === 0) { setError(t('bt.create.errAssets')); return }
    onCreate({
      title: title.trim(),
      assets,
      timingFrom: from || null,
      timingTo: to || null,
      capital: Math.max(0, parseFloat(balance.replace(',', '.')) || 0),
    })
    onClose()
  }

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="bt-set-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 z-[55] bg-black/65 backdrop-blur-md"
          />
          <div className="pointer-events-none fixed inset-0 z-[60] overflow-y-auto">
            <div className="flex min-h-full items-center justify-center px-4 py-10">
              <motion.div
                key="bt-set-modal"
                ref={dialogRef}
                initial={{ opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 12 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="pointer-events-auto w-full max-w-[480px] overflow-hidden rounded-2xl border border-[rgb(var(--overlay)/0.10)] bg-ink-800 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.7)]"
              >
                <form onSubmit={submit}>
                  <div className="flex items-center justify-between border-b border-[rgb(var(--overlay)/0.10)] px-5 py-4">
                    <h2 className="font-mono text-[15px] font-medium text-ink-50">
                      <span className="text-accent">$</span> {t('bt.create.title')}
                    </h2>
                    <button type="button" onClick={onClose} className="rounded-md p-1 text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.08)] hover:text-ink-50" aria-label={t('common.close')}>
                      <X size={16} />
                    </button>
                  </div>

                  <div className="space-y-5 px-5 py-5">
                    <label className="flex flex-col gap-1.5">
                      <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink-100">
                        {t('bt.create.name')} <span className="text-accent">*</span>
                      </span>
                      <input
                        ref={firstRef}
                        autoFocus
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder={t('bt.titlePlaceholder')}
                        className={fieldInput}
                      />
                    </label>

                    <div className="flex flex-col gap-1.5">
                      <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink-100">
                        {t('bt.create.assets')} <span className="text-accent">*</span>
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-[rgb(var(--overlay)/0.10)] bg-[rgb(var(--overlay)/0.04)] px-2 py-2 focus-within:border-accent-dim">
                        {assets.map((s) => (
                          <span key={s} className="inline-flex items-center gap-1 rounded-md bg-[rgb(var(--overlay)/0.08)] py-1 pl-2 pr-1 font-mono text-[12px] text-ink-50">
                            {s}
                            <button type="button" onClick={() => removeAsset(s)} className="rounded p-0.5 text-ink-100 hover:bg-down/20 hover:text-down" aria-label={t('bt.modal.removeAsset')}>
                              <X size={11} />
                            </button>
                          </span>
                        ))}
                        <input
                          value={assetInput}
                          onChange={(e) => setAssetInput(e.target.value)}
                          onKeyDown={onAssetKey}
                          onBlur={() => assetInput.trim() && addAsset(assetInput)}
                          placeholder={assets.length ? '' : 'EUR/USD, XAU/USD, BTC/USDT…'}
                          className="min-w-[120px] flex-1 bg-transparent px-1 font-mono text-[12.5px] text-ink-50 placeholder:text-ink-300 focus:outline-none"
                        />
                      </div>
                      {suggestions.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {suggestions.map((s) => (
                            <button
                              key={s}
                              type="button"
                              onClick={() => addAsset(s)}
                              className="rounded-md border border-[rgb(var(--overlay)/0.08)] px-2 py-0.5 font-mono text-[11px] text-ink-100 transition-colors hover:border-accent-dim hover:text-ink-100"
                            >
                              + {s}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink-100">{t('bt.create.timing')}</span>
                      <div className="flex items-center gap-2">
                        <div className="flex-1">
                          <DatePicker value={from} onChange={setFrom} max={to || today()} />
                        </div>
                        <span className="font-mono text-[12px] text-ink-100">—</span>
                        <div className="flex-1">
                          <DatePicker value={to} onChange={setTo} max={today()} />
                        </div>
                      </div>
                    </div>

                    <label className="flex flex-col gap-1.5">
                      <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink-100">{t('bt.create.balance')}</span>
                      <div className="relative">
                        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-[13px] text-ink-100">$</span>
                        <input
                          type="number"
                          step="any"
                          value={balance}
                          onChange={(e) => setBalance(e.target.value)}
                          className={`${fieldInput} pl-7 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none`}
                        />
                      </div>
                    </label>

                    {error && (
                      <div className="rounded-md border border-down/30 bg-down/10 px-3 py-1.5 font-mono text-[11px] text-down">{error}</div>
                    )}
                  </div>

                  <div className="flex items-center justify-end gap-2 border-t border-[rgb(var(--overlay)/0.10)] px-5 py-3.5">
                    <button type="button" onClick={onClose} className="rounded-lg border border-[rgb(var(--overlay)/0.10)] px-5 py-2.5 font-mono text-[12.5px] text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.08)] hover:text-ink-50">
                      {t('common.cancel')}
                    </button>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-ink-50 px-6 py-2.5 font-mono text-[12.5px] font-medium text-ink-950 transition-colors hover:bg-white active:scale-[0.99]"
                    >
                      <Check size={14} /> {t('bt.create.submit')}
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          </div>
        </>
      )}
    </AnimatePresence>
  )
}
