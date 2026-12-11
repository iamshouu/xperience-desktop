import { memo, useState } from 'react'
import { ImagePlus, Maximize2, Trash2 } from 'lucide-react'
import ImageLightbox from './ImageLightbox'
import StorageImage from './StorageImage'
import { CHART_KINDS, CHART_TIMEFRAMES, type TradeScreenshot } from '../lib/trades'
import { useT } from '../hooks/useT'

export default function ChartsEditor({
  screenshots,
  uploading,
  error,
  onPick,
  onDropFiles,
  onPatch,
  onRemove,
  maxShots = 10,
  starterShots = 4,
}: {
  screenshots: TradeScreenshot[]
  uploading: boolean
  error: string | null
  onPick: () => void
  onDropFiles: (files: File[]) => void
  onPatch: (id: string, patch: Partial<TradeScreenshot>) => void
  onRemove: (id: string) => void
  maxShots?: number
  starterShots?: number
}) {
  const { t } = useT()
  const [dragOver, setDragOver] = useState(false)
  const [lightbox, setLightbox] = useState<number | null>(null)

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    const files = Array.from(e.dataTransfer.files)
    if (files.length) onDropFiles(files)
  }

  const kindRank: Record<string, number> = { htf: 0, ltf: 1, entry: 2, result: 3 }
  const ordered = [...screenshots].sort(
    (a, b) => (kindRank[a.kind ?? ''] ?? 9) - (kindRank[b.kind ?? ''] ?? 9),
  )

  const emptySlots = Math.max(0, starterShots - screenshots.length)
  const canAddMore = screenshots.length >= starterShots && screenshots.length < maxShots

  return (
    <div
      className={['rounded-xl pt-2', dragOver ? 'outline outline-2 outline-accent/50' : ''].join(' ')}
      onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
    >
      <p className="mb-3 text-[12px] leading-relaxed text-ink-100">
        {t('atm.chartsIntro')} (<span className="font-mono">⌘/Ctrl+V</span>) {t('atm.chartsIntroPaste')}
      </p>

      {error && (
        <div className="mb-3 rounded-lg border border-down/30 bg-down/10 px-3 py-1.5 text-[11.5px] text-down">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3">
        {ordered.map((s, idx) => (
          <ChartCard
            key={s.id}
            shot={s}
            onPatch={onPatch}
            onRemove={onRemove}
            onOpen={() => setLightbox(idx)}
          />
        ))}

        {Array.from({ length: emptySlots }).map((_, j) => (
          <button
            key={`slot-${j}`}
            type="button"
            onClick={onPick}
            disabled={uploading}
            className="flex h-40 w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[rgb(var(--overlay)/0.12)] bg-[rgb(var(--overlay)/0.01)] text-ink-100 transition-colors hover:border-accent-dim/50 hover:bg-[rgb(var(--overlay)/0.02)] hover:text-ink-100 disabled:opacity-50"
          >
            <ImagePlus size={22} strokeWidth={1.5} />
            <span className="text-[12.5px]">{dragOver ? t('atm.dropToAdd') : t('atm.clickDropPaste')}</span>
          </button>
        ))}
      </div>

      {canAddMore && (
        <button
          type="button"
          onClick={onPick}
          disabled={uploading}
          className="mt-3 flex h-24 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[rgb(var(--overlay)/0.12)] bg-[rgb(var(--overlay)/0.01)] text-[12.5px] font-medium text-ink-100 transition-colors hover:border-accent-dim/50 hover:bg-[rgb(var(--overlay)/0.02)] hover:text-ink-100 disabled:opacity-50"
        >
          <ImagePlus size={16} />
          {uploading ? t('atm.uploading') : t('atm.addChart')}
          <span className="font-mono text-ink-100">· {screenshots.length}/{maxShots}</span>
        </button>
      )}

      <ImageLightbox shots={ordered} index={lightbox} onClose={() => setLightbox(null)} />
    </div>
  )
}

const ChartCard = memo(function ChartCard({
  shot,
  onPatch,
  onRemove,
  onOpen,
}: {
  shot: TradeScreenshot
  onPatch: (id: string, patch: Partial<TradeScreenshot>) => void
  onRemove: (id: string) => void
  onOpen: () => void
}) {
  const { t } = useT()
  const scale = shot.scale ?? 1
  const maxH = Math.round(420 * scale)
  const legacyTimeframe = shot.timeframe && !CHART_TIMEFRAMES.includes(shot.timeframe as typeof CHART_TIMEFRAMES[number])
    ? shot.timeframe
    : null
  return (
    <div className="group" style={{ contentVisibility: 'auto', containIntrinsicSize: '0 360px' }}>
      <div className="mb-2 overflow-hidden rounded-xl border border-[rgb(var(--overlay)/0.10)] bg-[rgb(var(--overlay)/0.025)]">
        <div className="flex min-h-12 flex-wrap items-center gap-2 px-2.5 py-2">
          <span className="mr-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-300">
            {t('atm.chartRole')}
          </span>
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label={t('atm.chartRole')}>
          {CHART_KINDS.map((k) => {
            const active = shot.kind === k.id
            return (
              <button
                key={k.id}
                type="button"
                onClick={() => onPatch(shot.id, { kind: k.id })}
                aria-pressed={active}
                className={[
                  'flex h-8 items-center rounded-lg border px-2.5 text-[10.5px] font-semibold uppercase tracking-[0.06em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-100/45',
                  active
                    ? 'border-ink-50/25 bg-ink-50 text-ink-950'
                    : 'border-transparent text-ink-200 hover:border-[rgb(var(--overlay)/0.12)] hover:bg-[rgb(var(--overlay)/0.05)] hover:text-ink-50',
                ].join(' ')}
              >
                {k.label}
              </button>
            )
          })}
          </div>

          <div className="ml-auto flex items-center gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
            {([['S', 0.7], ['M', 1], ['L', 1.3]] as const).map(([lbl, sc]) => (
              <button
                key={lbl}
                type="button"
                onClick={() => onPatch(shot.id, { scale: sc })}
                className={['flex h-8 w-8 items-center justify-center rounded-lg text-[10px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-100/45', scale === sc ? 'bg-[rgb(var(--overlay)/0.11)] text-ink-50' : 'text-ink-200 hover:bg-[rgb(var(--overlay)/0.05)] hover:text-ink-50'].join(' ')}
                aria-label={`Size ${lbl}`}
                aria-pressed={scale === sc}
              >
                {lbl}
              </button>
            ))}
            <button
              type="button"
              onClick={() => onRemove(shot.id)}
              className="ml-1 flex h-8 w-8 items-center justify-center rounded-lg text-ink-200 transition-colors hover:bg-down/15 hover:text-down focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-down/45"
              aria-label={t('atm.removeChart')}
            >
              <Trash2 size={14} />
            </button>
          </div>
        </div>

        <div className="flex min-h-12 flex-col items-start gap-1.5 border-t border-[rgb(var(--overlay)/0.08)] px-2.5 py-2 sm:flex-row sm:items-center sm:gap-2">
          <span className="mr-1 shrink-0 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-300">
            {t('atm.timeframe')}
          </span>
          <div
            className="flex min-w-0 flex-1 flex-wrap items-center gap-1"
            role="group"
            aria-label={t('atm.timeframe')}
          >
          <button
            type="button"
            onClick={() => onPatch(shot.id, { timeframe: null })}
            aria-pressed={!shot.timeframe}
            aria-label={t('atm.noTimeframe')}
            title={t('atm.noTimeframe')}
            className={[
              'flex h-8 min-w-8 shrink-0 items-center justify-center rounded-lg border px-2 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-100/45',
              !shot.timeframe
                ? 'border-ink-50/25 bg-ink-50 text-ink-950'
                : 'border-transparent text-ink-300 hover:border-[rgb(var(--overlay)/0.12)] hover:bg-[rgb(var(--overlay)/0.05)] hover:text-ink-50',
            ].join(' ')}
          >
            —
          </button>
          {CHART_TIMEFRAMES.map((tf) => {
            const active = shot.timeframe === tf
            return (
            <button
              key={tf}
              type="button"
              onClick={() => onPatch(shot.id, { timeframe: tf })}
              aria-pressed={active}
              className={[
                'flex h-8 min-w-9 shrink-0 items-center justify-center rounded-lg border px-2 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-100/45',
                active
                  ? 'border-ink-50/25 bg-ink-50 text-ink-950'
                  : 'border-transparent text-ink-200 hover:border-[rgb(var(--overlay)/0.12)] hover:bg-[rgb(var(--overlay)/0.05)] hover:text-ink-50',
              ].join(' ')}
            >
              {tf}
            </button>
            )
          })}
          {legacyTimeframe && (
            <button
              type="button"
              aria-pressed="true"
              className="flex h-8 min-w-9 shrink-0 items-center justify-center rounded-lg border border-ink-50/25 bg-ink-50 px-2 text-[11px] font-semibold text-ink-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-100/45"
            >
              {legacyTimeframe}
            </button>
          )}
          </div>
        </div>
      </div>

      <div className="relative">
        <StorageImage
          src={shot.url}
          alt={shot.caption || t('atm.chartAlt')}
          decoding="async"
          loading="lazy"
          onClick={onOpen}
          style={{ maxHeight: maxH }}
          className="w-full cursor-zoom-in rounded-lg object-contain"
        />
        <button
          type="button"
          onClick={onOpen}
          aria-label={t('atm.openFull')}
          title={t('atm.openFull')}
          className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-lg bg-black/55 text-white opacity-100 backdrop-blur-sm transition-opacity hover:bg-black/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100"
        >
          <Maximize2 size={13} />
        </button>
      </div>

      <input
        value={shot.caption}
        onChange={(e) => onPatch(shot.id, { caption: e.target.value })}
        placeholder={t('atm.noteOptional')}
        className="mt-1.5 w-full bg-transparent py-1 text-[12px] text-ink-100 placeholder:text-ink-400 focus:outline-none"
      />
    </div>
  )
})
