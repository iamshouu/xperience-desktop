import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { ChevronLeft, ChevronRight, ImageOff, Loader2, Maximize, RotateCcw, X, ZoomIn } from 'lucide-react'
import type { TradeScreenshot } from '../lib/trades'
import { useT } from '../hooks/useT'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'
import { useFocusTrap } from '../hooks/useFocusTrap'
import { resolveImageSource, storageImageIdentity } from "../desktop/media"
import StorageImage, { type ImageLoadPhase } from './StorageImage'
import './ImageLightbox.css'

interface Props { shots: TradeScreenshot[]; index: number | null; onClose: () => void; ariaLabel?: string }
const COPY = {
  ru: { title: 'Скриншоты сделки', close: 'Закрыть', previous: 'Предыдущий скриншот', next: 'Следующий скриншот', fit: 'Вписать', actual: '100%', zoom: 'Открыть в оригинальном размере', loading: 'Загружаем скриншот…', error: 'Не удалось загрузить изображение', retry: 'Попробовать ещё раз', entry: 'Вход', result: 'Результат' },
  en: { title: 'Trade screenshots', close: 'Close', previous: 'Previous screenshot', next: 'Next screenshot', fit: 'Fit', actual: '100%', zoom: 'View at original size', loading: 'Loading screenshot…', error: 'Could not load the image', retry: 'Try again', entry: 'Entry', result: 'Result' },
  uk: { title: 'Скриншоти угоди', close: 'Закрити', previous: 'Попередній скриншот', next: 'Наступний скриншот', fit: 'Вписати', actual: '100%', zoom: 'Відкрити в оригінальному розмірі', loading: 'Завантажуємо скриншот…', error: 'Не вдалося завантажити зображення', retry: 'Спробувати ще раз', entry: 'Вхід', result: 'Результат' },
}
const VIEWER_SIGN_OPTIONS = { signedUrlTtlSeconds: 300, cacheTtlMs: 240_000 }

function ImageFrame({ shot, zoomed, onReady, copy }: {
  shot: TradeScreenshot; zoomed: boolean; onReady: () => void; copy: typeof COPY.ru
}) {
  const [phase, setPhase] = useState<ImageLoadPhase>('loading')
  const [attempt, setAttempt] = useState(0)

  return (
    <div className={`xp-image-viewer__frame${zoomed ? ' is-zoomed' : ''}`}>
      {phase === 'loading' && <div className="xp-image-viewer__status" role="status"><Loader2 size={22} aria-hidden="true" /><span>{copy.loading}</span></div>}
      {phase === 'error' && <div className="xp-image-viewer__error" role="alert" onClick={event => event.stopPropagation()}>
        <ImageOff size={28} aria-hidden="true" /><p>{copy.error}</p>
        <button type="button" onClick={() => { setPhase('loading'); setAttempt(value => value + 1) }}><RotateCcw size={15} aria-hidden="true" />{copy.retry}</button>
      </div>}
      <StorageImage src={shot.url} resolveOptions={VIEWER_SIGN_OPTIONS} retryKey={attempt} onStatusChange={setPhase} alt={shot.caption || copy.title}
        className="xp-image-viewer__image" data-failed={phase === 'error' || undefined}
        decoding="async" fetchPriority="high" draggable={false} onClick={event => event.stopPropagation()}
        onLoad={onReady} />
    </div>
  )
}

function OpenLightbox({ shots, initialIndex, onClose, ariaLabel }: {
  shots: TradeScreenshot[]; initialIndex: number; onClose: () => void; ariaLabel?: string
}) {
  const { lang } = useT()
  const copy = COPY[lang]
  const [index, setIndex] = useState(() => Math.min(Math.max(initialIndex, 0), shots.length - 1))
  const [zoomed, setZoomed] = useState(false)
  const [readyIdentity, setReadyIdentity] = useState('')
  const dialogRef = useRef<HTMLDivElement>(null)
  const preloadRef = useRef<HTMLImageElement[]>([])
  const titleId = useId()
  const reduceMotion = useReducedMotion()
  useFocusTrap(dialogRef, true)
  const shot = shots[Math.min(index, shots.length - 1)]
  const many = shots.length > 1
  const identity = storageImageIdentity(shot.url)
  const markReady = useCallback(() => setReadyIdentity(identity), [identity])
  const go = useCallback((delta: number) => { setIndex(current => (current + delta + shots.length) % shots.length); setZoomed(false) }, [shots.length])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); onClose() }
      else if (event.key === 'ArrowRight' && !zoomed) { event.preventDefault(); go(1) }
      else if (event.key === 'ArrowLeft' && !zoomed) { event.preventDefault(); go(-1) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, onClose, zoomed])

  useEffect(() => {
    if (!many || readyIdentity !== identity) return
    let cancelled = false
    const timer = window.setTimeout(() => {
      const references = [...new Set([shots[(index + 1) % shots.length]?.url, shots[(index - 1 + shots.length) % shots.length]?.url])]
        .filter((url): url is string => !!url && storageImageIdentity(url) !== identity)
      void Promise.all(references.map(resolveImageSource)).then((sources) => {
        if (cancelled) return
        // Preload the actual signed URLs. `storage://…` references cannot be
        // fetched by the browser, so the former preload had no useful effect.
        preloadRef.current = sources.map((source) => {
          const image = new Image()
          image.decoding = 'async'
          image.fetchPriority = 'low'
          image.src = source
          return image
        })
      }).catch(() => undefined)
    }, 50)
    return () => { cancelled = true; window.clearTimeout(timer); preloadRef.current = [] }
  }, [index, many, readyIdentity, identity, shots])

  return (
    <motion.div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}
      initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.1 }} onClick={onClose} className="xp-image-viewer">
      <header className="xp-image-viewer__toolbar" onClick={event => event.stopPropagation()}>
        <h2 id={titleId}>{ariaLabel || copy.title}</h2>
        <div className="xp-image-viewer__actions">
          <button type="button" onClick={() => setZoomed(value => !value)} aria-pressed={zoomed} aria-label={zoomed ? copy.fit : copy.zoom}>
            {zoomed ? <Maximize size={17} aria-hidden="true" /> : <ZoomIn size={17} aria-hidden="true" />}<span>{zoomed ? copy.fit : copy.actual}</span>
          </button>
          <button type="button" onClick={onClose} aria-label={copy.close} data-dialog-initial-focus="true"><X size={20} aria-hidden="true" /></button>
        </div>
      </header>
      <div className="xp-image-viewer__stage">
        <ImageFrame key={identity} shot={shot} zoomed={zoomed} onReady={markReady} copy={copy} />
        {many && <>
          <button type="button" className="xp-image-viewer__arrow is-previous" onClick={event => { event.stopPropagation(); go(-1) }} aria-label={copy.previous}><ChevronLeft size={22} aria-hidden="true" /></button>
          <button type="button" className="xp-image-viewer__arrow is-next" onClick={event => { event.stopPropagation(); go(1) }} aria-label={copy.next}><ChevronRight size={22} aria-hidden="true" /></button>
        </>}
      </div>
      <footer className="xp-image-viewer__caption" onClick={event => event.stopPropagation()}>
        <span className="xp-image-viewer__metadata">{shot.kind === 'entry' ? copy.entry : shot.kind === 'result' ? copy.result : shot.kind?.toUpperCase()}{shot.kind && shot.timeframe ? ' · ' : ''}{shot.timeframe}</span>
        <p>{shot.caption}</p>
        <span className="xp-image-viewer__counter" aria-live="polite">{Math.min(index + 1, shots.length)} / {shots.length}</span>
      </footer>
    </motion.div>
  )
}

export default function ImageLightbox({ shots, index, onClose, ariaLabel }: Props) {
  const open = index != null && shots.length > 0
  useBodyScrollLock(open)
  return typeof document !== 'undefined' ? createPortal(
    <AnimatePresence>{open && <OpenLightbox key={`${index}:${shots[index]?.id ?? ''}`} shots={shots} initialIndex={index} onClose={onClose} ariaLabel={ariaLabel} />}</AnimatePresence>, document.body,
  ) : null
}
