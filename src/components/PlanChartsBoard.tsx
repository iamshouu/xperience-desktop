import { useState } from 'react'
import { ImagePlus, Loader2, Trash2 } from 'lucide-react'
import AutoTextarea from './AutoTextarea'
import ImageLightbox from './ImageLightbox'
import StorageImage from './StorageImage'
import TfPicker from './TfPicker'
import { usePlanShotUploads } from '../hooks/usePlanShotUploads'
import { sortByTimeframe, type PlanShot } from '../lib/tradingPlans'
import { isReadonlyDemo } from '../lib/demoSession'
import { useT } from '../hooks/useT'
import { PUBLIC_PLAN_COPY } from './public-plan/publicPlanCopy'
import './PlanChartsBoard.css'

interface Props {
  shots: PlanShot[]
  onChange: (shots: PlanShot[]) => void
  folder: string
  max?: number
  hint?: string
  pasteEnabled?: boolean
}

export default function PlanChartsBoard({ shots, onChange, folder, max = 8, hint, pasteEnabled = true }: Props) {
  const { t, lang } = useT()
  const readonly = isReadonlyDemo()
  const [dragOver, setDragOver] = useState(false)
  const [lightbox, setLightbox] = useState<number | null>(null)
  const { fileRef, uploading, error, addFiles, pick, full } = usePlanShotUploads({ shots, onChange, folder, max, pasteEnabled })
  const ordered = sortByTimeframe(shots)
  const empty = ordered.length === 0
  const patch = (id: string, value: Partial<PlanShot>) => onChange(shots.map(shot => shot.id === id ? { ...shot, ...value } : shot))

  return <div className={`plan-charts-board${dragOver ? ' is-dragging' : ''}`}
    onDragOver={event => { if (readonly) return; event.preventDefault(); setDragOver(true) }}
    onDragLeave={event => { if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDragOver(false) }}
    onDrop={event => { event.preventDefault(); setDragOver(false); if (!readonly) void addFiles(Array.from(event.dataTransfer.files)) }}>
    <input ref={fileRef} type="file" accept="image/*" multiple hidden disabled={readonly} onChange={event => void addFiles(Array.from(event.target.files ?? []))} />
    {empty && hint && !readonly && <p className="pcb-hint">{hint}</p>}
    {empty && readonly && <p className="pcb-hint">{PUBLIC_PLAN_COPY[lang].noCharts}</p>}
    {error && <p className="pcb-error" role="alert">{error}</p>}
    <div className="pcb-grid">{ordered.map((shot, index) => <figure key={shot.id}>
      <button type="button" className="pcb-image" aria-label={`${PUBLIC_PLAN_COPY[lang].open} ${shot.timeframe || ''}`.trim()} onClick={() => setLightbox(index)}>
        <StorageImage src={shot.url} alt={shot.caption || t('atm.chartAlt')} loading="lazy" decoding="async" />
      </button>
      <figcaption>
        <div className="pcb-caption-heading">{readonly ? shot.timeframe && <strong>{shot.timeframe}</strong> : <>
          <TfPicker value={shot.timeframe} onChange={timeframe => patch(shot.id, { timeframe })} />
          <button type="button" className="pcb-remove" onClick={() => onChange(shots.filter(value => value.id !== shot.id))} aria-label={t('plans.shots.remove')} title={t('plans.shots.remove')}><Trash2 size={15} /></button>
        </>}</div>
        {(shot.caption || !readonly) && <AutoTextarea value={shot.caption} disabled={readonly} aria-label={t('plans.shots.notePh')} onChange={event => patch(shot.id, { caption: event.target.value })} minRows={1} placeholder={t('plans.shots.notePh')} className="pcb-caption" />}
      </figcaption>
    </figure>)}</div>
    {!readonly && !full && <div className={`pcb-upload${empty ? ' is-empty' : ''}`}>
      <button type="button" className="pcb-add" onClick={pick} disabled={uploading}>
        {uploading ? <Loader2 size={17} className="animate-spin" aria-hidden="true" /> : <ImagePlus size={17} aria-hidden="true" />}
        <span>{uploading ? t('atm.uploading') : dragOver ? t('atm.dropToAdd') : empty ? t('plans.shots.drop') : t('plans.shots.add')}</span>
      </button>
      {!empty && <span className="pcb-count">{ordered.length} / {max}</span>}
    </div>}
    <ImageLightbox shots={ordered} index={lightbox} onClose={() => setLightbox(null)} ariaLabel={t('plans.detail.tda')} />
  </div>
}
