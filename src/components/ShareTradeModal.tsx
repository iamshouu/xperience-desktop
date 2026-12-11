import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { toBlob, toPng } from 'html-to-image'
import { Check, Copy, Download, Loader2, Settings2, X } from 'lucide-react'
import TradeShareCard from './TradeShareCard'
import {
  CARD_SIZES,
  readPnlCardOptions,
  SHARE_CARD_ASSETS,
  type PnlCardOptions,
  type ShareOrientation,
  writePnlCardOptions,
} from './tradeShareCardConfig'
import type { Currency } from '../lib/profile'
import type { ComputedTrade } from '../lib/trades'
import { useT } from '../hooks/useT'
import { useProfile } from '../hooks/useProfile'
import { useAuth } from '../hooks/useAuth'
import { useFocusTrap } from '../hooks/useFocusTrap'
import { DEMO_MODE } from '../lib/demoData'

interface Props {
  open: boolean
  onClose: () => void
  trade: ComputedTrade
  capital: number
  currency: Currency
}

const PREVIEW_SCALE: Record<ShareOrientation, number> = { vertical: 0.43, horizontal: 0.46 }
const EXPORT_OPTS = { pixelRatio: 2, skipFonts: true } as const

function withTimeout<T>(p: Promise<T>, ms = 15000): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error('render-timeout')), ms)),
  ])
}

async function waitForCardFonts(): Promise<void> {
  if (!('fonts' in document)) return
  await withTimeout(document.fonts.ready, 5000).catch(() => undefined)
}

export default function ShareTradeModal({ open, onClose, trade, capital, currency }: Props) {
  const { t } = useT()
  const dialogRef = useRef<HTMLDivElement>(null)
  useFocusTrap(dialogRef, open)
  const cardRef = useRef<HTMLDivElement>(null)
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [busy, setBusy] = useState<null | 'download' | 'image'>(null)
  const [copied, setCopied] = useState<null | 'image'>(null)
  const [error, setError] = useState<string | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const orientation: ShareOrientation = 'vertical'

  const [profile] = useProfile()
  const { user } = useAuth()
  const shareUser = {
    name: profile.displayName?.trim() || user?.displayName?.trim() || profile.handle?.trim() || user?.email?.split('@')[0] || (DEMO_MODE ? 'Demo Trader' : 'Trader'),
    handle: profile.handle,
  }
  const settingsScope = user?.uid ?? 'guest'
  const [cardPreference, setCardPreference] = useState<{ scope: string; options: PnlCardOptions }>(() => ({
    scope: settingsScope,
    options: readPnlCardOptions(settingsScope),
  }))
  const cardOptions = cardPreference.scope === settingsScope ? cardPreference.options : readPnlCardOptions(settingsScope)

  useEffect(() => {
    if (cardPreference.scope !== settingsScope) return
    writePnlCardOptions(settingsScope, cardOptions)
  }, [settingsScope, cardOptions, cardPreference.scope])

  const updateCardOptions = (update: (current: PnlCardOptions) => PnlCardOptions) => {
    setCardPreference({ scope: settingsScope, options: update(cardOptions) })
  }

  // Preload the visual assets so the preview and exported PNG are complete.
  const [imgReady, setImgReady] = useState(false)
  useEffect(() => {
    if (!open) return
    let alive = true
    let done = 0
    for (const src of SHARE_CARD_ASSETS) {
      const img = new Image()
      img.onload = () => { if (alive && ++done >= SHARE_CARD_ASSETS.length) setImgReady(true) }
      img.onerror = () => { if (alive) setError(t('stm.errRender')) }
      img.src = src
    }
    return () => { alive = false }
  }, [open, t])

  const flash = () => {
    setCopied('image')
    if (copyTimer.current) clearTimeout(copyTimer.current)
    copyTimer.current = setTimeout(() => setCopied(null), 1600)
  }

  useEffect(() => () => { if (copyTimer.current) clearTimeout(copyTimer.current) }, [])

  // Fit the preview to the modal width so the wide (horizontal) card never
  // overflows on narrow screens — capped at the per-orientation max scale.
  const previewWrapRef = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState(0.5)
  useEffect(() => {
    const el = previewWrapRef.current
    if (!open || !el) return
    const update = () => setFit(Math.min(PREVIEW_SCALE[orientation], el.clientWidth / CARD_SIZES[orientation].w))
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [open, orientation])

  const download = async () => {
    if (!cardRef.current) return
    setBusy('download'); setError(null)
    try {
      await waitForCardFonts()
      const dataUrl = await withTimeout(toPng(cardRef.current, EXPORT_OPTS))
      const a = document.createElement('a')
      a.href = dataUrl
      a.download = `xperience-${trade.symbol}-${orientation}.png`
      a.click()
    } catch {
      setError(t('stm.errRender'))
    } finally {
      setBusy(null)
    }
  }

  const copyImage = async () => {
    if (!cardRef.current) return
    setBusy('image'); setError(null)
    try {
      await waitForCardFonts()
      const blob = await withTimeout(toBlob(cardRef.current, EXPORT_OPTS))
      if (!blob) throw new Error('no blob')
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      flash()
    } catch {
      setError(t('stm.errCopyImage'))
    } finally {
      setBusy(null)
    }
  }

  const size = CARD_SIZES[orientation]

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 z-[65] bg-black/70 backdrop-blur-md"
          />
          <div className="pointer-events-none fixed inset-0 z-[70] overflow-y-auto">
            <div className="flex min-h-full items-center justify-center px-4 py-4">
              <motion.div
                key="modal"
                ref={dialogRef}
                initial={{ opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 12 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="glass pointer-events-auto w-full max-w-[500px] overflow-hidden rounded-2xl shadow-[0_30px_80px_-30px_rgba(0,0,0,0.7)]"
              >
                <div className="flex items-center justify-between border-b border-[rgb(var(--overlay)/0.06)] px-5 py-3.5">
                  <h2 className="text-[13.5px] font-medium text-ink-50">{t('stm.title')}</h2>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={onClose}
                      className="rounded-md p-1 text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.04)] hover:text-ink-50"
                      aria-label={t('common.close')}
                    >
                      <X size={15} />
                    </button>
                  </div>
                </div>

                <div className="px-5 py-5">
                  <div ref={previewWrapRef} className="w-full">
                    <div
                      className="relative mx-auto overflow-hidden"
                      style={{ width: size.w * fit, height: size.h * fit, borderRadius: 22 * fit }}
                    >
                      <div style={{ transform: `scale(${fit})`, transformOrigin: 'top left', opacity: imgReady ? 1 : 0, transition: 'opacity 0.25s ease' }}>
                        <TradeShareCard ref={cardRef} trade={trade} capital={capital} currency={currency} orientation={orientation} user={shareUser} options={cardOptions} />
                      </div>
                  {!imgReady && (
                        <div
                          className="absolute inset-0 flex flex-col items-center justify-center gap-2"
                          style={{ background: 'linear-gradient(160deg,#0c0f14,#080b0e)' }}
                        >
                          <Loader2 size={22} className="animate-spin text-ink-100" />
                          <span className="text-[11px] text-ink-100">{t('stm.rendering')}</span>
                        </div>
                  )}
                </div>
              </div>

                  <div className="mt-4 overflow-hidden rounded-xl border border-[rgb(var(--overlay)/0.08)] bg-[rgb(var(--overlay)/0.025)]">
                    <button
                      type="button"
                      onClick={() => setSettingsOpen((value) => !value)}
                      className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors hover:bg-[rgb(var(--overlay)/0.04)]"
                      aria-expanded={settingsOpen}
                    >
                      <span className="flex items-center gap-2 text-[12.5px] font-medium text-ink-50">
                        <Settings2 size={14} className="text-accent" />
                        {t('stm.settings')}
                      </span>
                      <span className="text-[11px] text-ink-100">{settingsOpen ? t('common.hide') : t('common.show')}</span>
                    </button>
                    {settingsOpen && (
                      <div className="grid grid-cols-1 gap-px border-t border-[rgb(var(--overlay)/0.06)] bg-[rgb(var(--overlay)/0.05)] sm:grid-cols-2">
                        {([
                          ['showEntryPrice', t('stm.showEntry')],
                          ['showLastPrice', t('stm.showLast')],
                          ['showVolume', t('stm.showVolume')],
                          ['showDates', t('stm.showDates')],
                          ['showHoldTime', t('stm.showHold')],
                          ['showNickname', t('stm.showNickname')],
                          ['showWatermark', t('stm.showWatermark')],
                        ] as Array<[keyof PnlCardOptions, string]>).map(([key, label]) => {
                          const checked = cardOptions[key]
                          return (
                            <div key={key} className="flex items-center justify-between gap-3 bg-[var(--color-popover)] px-3.5 py-2.5 text-[12px] text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.045)]">
                              <span>{label}</span>
                              <button
                                type="button"
                                role="switch"
                                aria-checked={checked}
                                onClick={() => updateCardOptions((current) => ({ ...current, [key]: !current[key] }))}
                                className={['relative h-5 w-9 shrink-0 rounded-full border transition-colors', checked ? 'border-accent bg-accent' : 'border-[rgb(var(--overlay)/0.16)] bg-[rgb(var(--overlay)/0.08)]'].join(' ')}
                              >
                                <span className={['absolute top-0.5 h-3.5 w-3.5 rounded-full bg-white transition-transform', checked ? 'translate-x-[17px]' : 'translate-x-0.5'].join(' ')} />
                              </button>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>

                  {error && (
                    <div className="mt-4 rounded-lg border border-down/30 bg-down/10 px-3 py-1.5 text-[11.5px] text-down">
                      {error}
                    </div>
                  )}

                  <div className="mt-5 grid grid-cols-2 gap-2">
                    <button
                      onClick={download}
                      disabled={!imgReady || busy !== null}
                      className="inline-flex items-center justify-center gap-2 rounded-lg bg-ink-50 px-4 py-2.5 text-[12.5px] font-medium text-ink-950 transition-colors hover:bg-white disabled:opacity-60"
                    >
                      <Download size={14} /> {busy === 'download' ? t('stm.rendering') : t('stm.download')}
                    </button>
                    <button
                      onClick={copyImage}
                      disabled={!imgReady || busy !== null}
                      className="inline-flex items-center justify-center gap-2 rounded-lg border border-[rgb(var(--overlay)/0.10)] bg-[rgb(var(--overlay)/0.03)] px-4 py-2.5 text-[12.5px] font-medium text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.06)] disabled:opacity-60"
                    >
                      {copied === 'image' ? <Check size={14} className="text-up" /> : <Copy size={14} />}
                      {copied === 'image' ? t('stm.copied') : busy === 'image' ? t('stm.rendering') : t('stm.copyImage')}
                    </button>
                  </div>
                </div>
              </motion.div>
            </div>
          </div>
        </>
      )}
    </AnimatePresence>
  )
}
