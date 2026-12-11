import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Pencil, Plus, SkipForward, Trash2 } from 'lucide-react'
import PlanFormModal from '../../components/PlanFormModal'
import ConfirmDialog from '../../components/ConfirmDialog'
import TickerLogo from '../../components/TickerLogo'
import AutoTextarea from '../../components/AutoTextarea'
import SetupList from '../../components/SetupList'
import PlanChartsBoard from '../../components/PlanChartsBoard'
import { PUBLIC_PLAN_COPY } from '../../components/public-plan/publicPlanCopy'
import { PLAN_EDITOR_COPY } from '../../components/planEditorCopy'
import { planDatesLabel } from './PlansSection'
import { useT } from '../../hooks/useT'
import { useTheme } from '../../hooks/useTheme'
import { useProfile } from '../../hooks/useProfile'
import { useTradingPlans } from '../../hooks/useTradingPlans'
import { useTrades } from '../../hooks/useTrades'
import { computePlanStats, NARRATIVES, newUpdateId, planTimeStatus, type PlanNarrative, type PlanUpdate, type TradingPlan } from '../../lib/tradingPlans'
import { localeOf } from '../../lib/i18n'
import { isReadonlyDemo } from '../../lib/demoSession'
import { optionLabel, realizedR, usedSetups, type ComputedTrade } from '../../lib/trades'
import '../../components/planDocument.css'
import './PlanDetailPage.css'

function createPlanUpdate(): PlanUpdate {
  return { id: newUpdateId(), createdAt: Date.now(), narrative: null, note: '', shots: [] }
}

export default function PlanDetailPage() {
  const { planId } = useParams<{ planId: string }>()
  const navigate = useNavigate()
  const { t, lang } = useT()
  const { theme } = useTheme()
  const [profile] = useProfile()
  const copy = PUBLIC_PLAN_COPY[lang]
  const editorCopy = PLAN_EDITOR_COPY[lang]
  const readonly = isReadonlyDemo()
  const { plans, loaded, update, remove } = useTradingPlans()
  const trades = useTrades()
  const [editOpen, setEditOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteFailed, setDeleteFailed] = useState(false)
  const [dropUpdate, setDropUpdate] = useState<PlanUpdate | null>(null)
  const [focusId, setFocusId] = useState<string | null>(null)
  // Only the last chart board touched may claim an image pasted from the clipboard.
  const [pasteTarget, setPasteTarget] = useState('tda')
  const [draft, setDraft] = useState<Partial<TradingPlan> | null>(null)
  const pendingRef = useRef<Partial<TradingPlan>>({})
  const flushRef = useRef<(() => void) | null>(null)
  const timerRef = useRef<number | null>(null)
  useEffect(() => () => flushRef.current?.(), [])

  const plan = plans.find(p => p.id === planId) ?? null
  const stats = useMemo(() => plan ? computePlanStats(plan, trades) : null, [plan, trades])
  const setupSuggestions = useMemo(() => usedSetups(trades), [trades])
  const locale = localeOf(lang)
  const fmtStamp = (ms: number) => new Date(ms).toLocaleString(locale, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

  if (!loaded && !plan) return <div className="plan-document plan-editor" data-reading-theme={theme}><div className="pp-document pp-state" aria-busy="true"><p>{copy.loading}</p></div></div>
  if (!plan) return <div className="plan-document plan-editor" data-reading-theme={theme}><div className="pp-document pp-state"><h1>{t('plans.detail.notFound')}</h1><button type="button" className="pe-button" onClick={() => navigate('/app/plans')}><ArrowLeft size={16} />{t('plans.detail.back')}</button></div></div>

  const view: TradingPlan = draft ? { ...plan, ...draft } : plan
  const commit = (patch: Partial<TradingPlan>) => {
    if (readonly) return
    pendingRef.current = { ...pendingRef.current, ...patch }
    setDraft({ ...pendingRef.current })
    if (timerRef.current) window.clearTimeout(timerRef.current)
    const flush = () => {
      if (timerRef.current) window.clearTimeout(timerRef.current)
      timerRef.current = null
      flushRef.current = null
      const pending = pendingRef.current
      pendingRef.current = {}
      update(plan.id, pending)
      setDraft(null)
    }
    flushRef.current = flush
    timerRef.current = window.setTimeout(flush, 600)
  }
  const status = planTimeStatus(view)
  const feed = [...view.updates].sort((a, b) => a.createdAt - b.createdAt)
  const author = profile.handle ? `@${profile.handle}` : profile.displayName || copy.unnamed
  // The parameter form owns only these fields; inline content must not be overwritten.
  const savePlan = (value: TradingPlan) => update(value.id, {
    period: value.period, dateFrom: value.dateFrom, dateTo: value.dateTo,
    title: value.title, symbol: value.symbol, narrative: value.narrative,
    maxRiskPct: value.maxRiskPct, maxTrades: value.maxTrades,
  })
  const openEdit = () => { flushRef.current?.(); setEditOpen(true) }
  const discardPendingEdits = () => {
    if (timerRef.current) window.clearTimeout(timerRef.current)
    timerRef.current = null
    flushRef.current = null
    pendingRef.current = {}
    setDraft(null)
  }
  const confirmPlanDelete = async () => {
    if (deleting) return
    // A delayed patch after removal would recreate the deleted document.
    discardPendingEdits()
    setDeleting(true)
    setDeleteFailed(false)
    try { await remove(plan); setConfirmDelete(false); await navigate('/app/plans') }
    catch (error) { console.error('[plans] delete failed:', error); setDeleteFailed(true) }
    finally { setDeleting(false) }
  }
  const addUpdate = () => {
    const entry = createPlanUpdate()
    commit({ updates: [...view.updates, entry] })
    setFocusId(entry.id)
    setPasteTarget(entry.id)
  }
  const patchUpdate = (id: string, patch: Partial<PlanUpdate>) => {
    const updates = view.updates.map(entry => entry.id === id ? { ...entry, ...patch } : entry)
    commit({ updates, ...(patch.narrative ? { narrative: patch.narrative } : {}) })
  }
  const removeUpdate = (entry: PlanUpdate) => { commit({ updates: view.updates.filter(value => value.id !== entry.id) }); setDropUpdate(null) }
  const askRemoveUpdate = (entry: PlanUpdate) => {
    if (!entry.note.trim() && entry.shots.length === 0) removeUpdate(entry)
    else setDropUpdate(entry)
  }
  const tradeRow = (trade: ComputedTrade) => {
    const skipped = trade.status === 'skipped'
    const r = trade.status === 'closed' ? realizedR(trade) : null
    return <button key={trade.id} type="button" className="pe-trade" onClick={() => navigate(`/app/trades/${trade.id}`)}>
      <time dateTime={trade.date}>{new Date(trade.date).toLocaleDateString(locale, { day: 'numeric', month: 'short' })}</time>
      <TickerLogo symbol={trade.symbol} size={18} /><strong>{trade.symbol}</strong>
      <span className={trade.side === 'long' ? 'text-up' : 'text-down'}>{trade.side === 'long' ? t('tshare.long') : t('tshare.short')}</span>
      {skipped ? <span className="pe-trade-result"><SkipForward size={13} />{trade.skipReason ? optionLabel(trade.skipReason, lang) : t('trades.pill.skipped')}</span>
        : <span className={`pe-trade-result ${r == null ? '' : r > 0 ? 'text-up' : r < 0 ? 'text-down' : ''}`}>{r == null ? t('tshare.open') : `${r >= 0 ? '+' : '−'}${Math.abs(r).toFixed(2)}R`}</span>}
    </button>
  }

  return <div className="plan-document plan-editor" data-reading-theme={theme} lang={lang}>
    <article className="pp-document pe-document">
      <div className="pe-toolbar">
        <button type="button" className="pe-back" onClick={() => navigate('/app/plans')}><ArrowLeft size={16} />{t('plans.detail.back')}</button>
        <div className="pe-actions">
          <button type="button" className="pe-button" onClick={openEdit} disabled={readonly}><Pencil size={15} />{editorCopy.parameters}</button>
          <button type="button" className="pe-icon-button" onClick={() => { setDeleteFailed(false); setConfirmDelete(true) }} aria-label={t('plans.detail.delete')} title={t('plans.detail.delete')} disabled={readonly}><Trash2 size={16} /></button>
        </div>
      </div>
      <div className="pp-plan-heading">
        <div className="pp-instrument-heading">{view.symbol && <TickerLogo symbol={view.symbol} size={40} />}<h1>{view.symbol || view.title || copy.noInstrument}</h1></div>
        {view.symbol && view.title && <p className="pp-plan-title">{view.title}</p>}
        <dl className="pp-properties">
          <div><dt>{copy.author}</dt><dd className="pp-author"><strong>{author}</strong>{profile.handle && profile.displayName && <span>{profile.displayName}</span>}</dd></div>
          <div><dt>{copy.narrative}</dt><dd><span className="pp-tag" data-direction={view.narrative}>{t(`plans.narrative.${view.narrative}`)}</span></dd></div>
          <div><dt>{copy.planStatus}</dt><dd><span className="pp-tag" data-status={status}>{copy.status[status]}</span></dd></div>
          <div><dt>{copy.period}</dt><dd>{t(`plans.period.${view.period}`)} · {planDatesLabel(view, locale)}</dd></div>
          <div><dt>{editorCopy.created}</dt><dd><time dateTime={new Date(view.createdAt).toISOString()}>{fmtStamp(view.createdAt)}</time></dd></div>
          {view.maxRiskPct != null && <div><dt>{copy.risk}</dt><dd>{view.maxRiskPct.toLocaleString(locale)}%</dd></div>}
          {view.maxTrades != null && <div><dt>{copy.trades}</dt><dd>{view.maxTrades}</dd></div>}
        </dl>
        {!readonly && <p className="pe-autosave">{editorCopy.autosave}</p>}
      </div>

      <section className="pp-section"><h2 id="plan-context-heading">{copy.context}</h2><AutoTextarea aria-labelledby="plan-context-heading" disabled={readonly} value={view.context} onChange={event => commit({ context: event.target.value })} minRows={2} className="pe-prose-field" placeholder={t('plans.detail.contextPh')} /></section>
      <section className="pp-section pe-analysis"><h2>{copy.charts}</h2><div onMouseDownCapture={() => setPasteTarget('tda')} onFocusCapture={() => setPasteTarget('tda')}>
        <PlanChartsBoard shots={view.tda} onChange={tda => commit({ tda })} folder={plan.id} hint={t('plans.detail.tdaHint')} pasteEnabled={!editOpen && !confirmDelete && pasteTarget === 'tda'} />
      </div></section>
      <section className="pp-section"><h2>{copy.setups}</h2><fieldset disabled={readonly} className="pe-setups"><SetupList value={view.setups} onChange={setups => commit({ setups })} suggestions={setupSuggestions} /></fieldset></section>
      <section className="pp-section"><h2 id="plan-rules-heading">{copy.rules}</h2><AutoTextarea aria-labelledby="plan-rules-heading" disabled={readonly} value={view.notes} onChange={event => commit({ notes: event.target.value })} minRows={2} className="pe-prose-field" placeholder={t('plans.detail.notesPh')} /></section>
      <section className="pp-section pe-updates">
        <div className="pe-section-heading"><h2>{copy.updates}</h2><button type="button" className="pe-button" onClick={addUpdate} disabled={readonly}><Plus size={15} />{t('plans.detail.addUpdate')}</button></div>
        {feed.length === 0 ? <p className="pe-empty">{t('plans.detail.updatesEmpty')}</p> : <ol>{feed.map(entry => <li key={entry.id} onMouseDownCapture={() => setPasteTarget(entry.id)} onFocusCapture={() => setPasteTarget(entry.id)}>
          <div className="pe-update-heading"><time dateTime={new Date(entry.createdAt).toISOString()}>{fmtStamp(entry.createdAt)}</time>
            <select disabled={readonly} value={entry.narrative || ''} aria-label={t('plans.detail.updateNarrative')} className="pe-narrative-select" onChange={event => patchUpdate(entry.id, { narrative: event.target.value ? event.target.value as PlanNarrative : null })}>
              <option value="">{t('plans.detail.narrativeSame')}</option>{NARRATIVES.map(narrative => <option key={narrative} value={narrative}>{t(`plans.narrative.${narrative}`)}</option>)}
            </select>
            <button type="button" className="pe-icon-button" onClick={() => askRemoveUpdate(entry)} aria-label={t('plans.update.delete')} title={t('plans.update.delete')} disabled={readonly}><Trash2 size={15} /></button>
          </div>
          <AutoTextarea autoFocus={entry.id === focusId} aria-label={t('plans.detail.updateNotePh')} disabled={readonly} value={entry.note} onChange={event => patchUpdate(entry.id, { note: event.target.value })} minRows={2} placeholder={t('plans.detail.updateNotePh')} className="pe-prose-field" />
          <PlanChartsBoard shots={entry.shots} onChange={shots => patchUpdate(entry.id, { shots })} folder={plan.id} max={6} pasteEnabled={!editOpen && !confirmDelete && pasteTarget === entry.id} />
        </li>)}</ol>}
      </section>
      <section className="pp-section"><h2 id="plan-review-heading">{copy.review}</h2><AutoTextarea aria-labelledby="plan-review-heading" disabled={readonly} value={view.review} onChange={event => commit({ review: event.target.value })} minRows={2} placeholder={t('plans.detail.reviewPh')} className="pe-prose-field" /></section>

      <section className="pp-section pe-results"><h2>{editorCopy.results}</h2>{stats && <dl className="pe-stats">
        <div><dt>{editorCopy.results}</dt><dd className={stats.rSum > 0 ? 'text-up' : stats.rSum < 0 ? 'text-down' : ''}>{stats.rSum >= 0 ? '+' : '−'}{Math.abs(stats.rSum).toFixed(2)}R{stats.hasPct && <span> · {stats.pctSum >= 0 ? '+' : '−'}{Math.abs(stats.pctSum).toFixed(2)}%</span>}</dd></div>
        <div><dt>{t('plans.detail.tradesUsed')}</dt><dd className={view.maxTrades != null && stats.tradesUsed > view.maxTrades ? 'text-down' : ''}>{stats.tradesUsed}{view.maxTrades != null && ` / ${view.maxTrades}`}</dd></div>
        <div><dt>{t('plans.detail.riskUsed')}</dt><dd className={view.maxRiskPct != null && stats.riskUsed > view.maxRiskPct ? 'text-down' : ''}>{stats.riskUsed.toFixed(2)}{view.maxRiskPct != null && ` / ${view.maxRiskPct.toFixed(2)}`}%</dd></div>
        <div><dt>{t('plans.detail.winrate')}</dt><dd>{stats.winRate != null ? `${Math.round(stats.winRate)}%` : '—'}</dd></div>
        <div><dt>{t('plans.detail.skippedT')}</dt><dd>{stats.skipped.length}</dd></div>
      </dl>}</section>
      <section className="pp-section pe-trades"><h2>{t('plans.detail.linked')}</h2>{stats && stats.taken.length > 0 ? stats.taken.map(tradeRow) : <p className="pe-empty">{t('plans.detail.noTrades')}</p>}
        {stats && stats.skipped.length > 0 && <><h3>{t('plans.detail.skippedList')}</h3>{stats.skipped.map(tradeRow)}</>}
      </section>
    </article>

    <PlanFormModal open={editOpen} onClose={() => setEditOpen(false)} onSave={savePlan} editPlan={view} />
    <ConfirmDialog open={confirmDelete} title={t('plans.delete.title')} message={[t('plans.delete.message'), deleteFailed ? t('plans.delete.failed') : ''].filter(Boolean).join(' ')} tone="danger" busy={deleting} onConfirm={() => { void confirmPlanDelete() }} onCancel={() => { if (!deleting) { setConfirmDelete(false); setDeleteFailed(false) } }} />
    <ConfirmDialog open={dropUpdate != null} title={t('plans.update.deleteTitle')} message={t('plans.update.deleteMessage')} tone="danger" onConfirm={() => dropUpdate && removeUpdate(dropUpdate)} onCancel={() => setDropUpdate(null)} />
  </div>
}
