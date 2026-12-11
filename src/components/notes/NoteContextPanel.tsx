import { useEffect, useMemo, useRef, useState } from 'react'
import { Link as RouterLink, useLocation } from 'react-router-dom'
import { ArrowUpRight, Check, ChevronDown, Link2, Search, Tags, X } from 'lucide-react'
import { useT } from '../../hooks/useT'
import { useFocusTrap } from '../../hooks/useFocusTrap'
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock'
import type { Note } from '../../lib/notes'
import type { TradesQuery } from '../../hooks/useTrades'
import type { ComputedTrade } from '../../lib/trades'
import { normalizeNoteTags } from '../../lib/noteWorkspace'
import { notesCopy } from './notesWorkspaceCopy'

export default function NoteContextPanel({ note, tradesQuery, onChange }: {
  note: Note; tradesQuery: TradesQuery; onChange: (patch: Partial<Note>) => Promise<void>
}) {
  const { lang } = useT()
  const c = notesCopy(lang)
  const location = useLocation()
  const [tagDraft, setTagDraft] = useState('')
  const [picker, setPicker] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failedPatch, setFailedPatch] = useState<Partial<Note> | null>(null)
  const tags = note.tags ?? []
  const linkedIds = note.linkedTradeIds ?? []
  const byId = useMemo(() => new Map(tradesQuery.trades.map(trade => [trade.id, trade])), [tradesQuery.trades])
  const linkedTags = normalizeNoteTags(linkedIds.flatMap(id => byId.get(id)?.tags ?? []))
  async function save(patch: Partial<Note>): Promise<boolean> {
    setBusy(true)
    setFailedPatch(null)
    try { await onChange(patch); return true }
    catch { setFailedPatch(patch); return false }
    finally { setBusy(false) }
  }
  async function addTag(value: string) {
    if (!value.trim() || busy) return
    const next = normalizeNoteTags([...tags, value])
    if (next.length > 12 || value.trim().replace(/^#+/, '').length > 32) return
    if (await save({ tags: next })) setTagDraft('')
  }
  return (
    <details className="nw-context" open>
      <summary><Tags size={15} /><span>{c.context}</span><ChevronDown size={14} /></summary>
      <div className="nw-context-body">
        <div className="nw-tags" aria-label={c.tagLabel}>
          {tags.map(tag => <span className="nw-tag" key={tag}>#{tag}<button type="button" disabled={busy} aria-label={`${c.removeTag}: ${tag}`} onClick={() => void save({ tags: tags.filter(item => item !== tag) })}><X size={12} /></button></span>)}
          <input aria-label={c.addTag} value={tagDraft} maxLength={33} placeholder={c.addTag} disabled={busy || tags.length >= 12} onChange={event => setTagDraft(event.target.value)} onKeyDown={event => {
            if (event.key === 'Enter' || event.key === ',') { event.preventDefault(); void addTag(tagDraft) }
          }} />
          {tagDraft.trim() && <button type="button" className="nw-icon" disabled={busy} aria-label={c.save} onClick={() => void addTag(tagDraft)}><Check size={15} /></button>}
        </div>
        {(tags.length >= 12 || tagDraft.trim().length > 32) && <p className="nw-muted">{c.tagLimit}</p>}
        <div className="nw-linked-head"><span>{c.linked} <b>{linkedIds.length}</b></span><button type="button" className="nw-button" onClick={() => setPicker(true)} disabled={busy}><Link2 size={14} />{c.linkTrades}</button></div>
        {linkedIds.length === 0 && <p className="nw-muted">{c.linkHint}</p>}
        <div className="nw-linked-list">
          {linkedIds.map(id => {
            const trade = byId.get(id)
            return <div className="nw-linked-trade" key={id}>
              {trade ? <><RouterLink className="nw-trade-link" to={`/app/trades/${encodeURIComponent(id)}`} state={{ notesReturnTo: location.pathname + location.search }}><TradeSummary trade={trade} /><ArrowUpRight size={14} /></RouterLink></> : <span className="nw-missing" title={c.missingTradeHint}>{tradesQuery.loading ? '…' : c.missingTrade}</span>}
              <button className="nw-icon" type="button" disabled={busy} aria-label={`${c.unlink}: ${trade?.symbol ?? id}`} onClick={() => void save({ linkedTradeIds: linkedIds.filter(item => item !== id) })}><X size={14} /></button>
            </div>
          })}
        </div>
        {linkedTags.length > 0 && <div className="nw-tag-suggestions"><span>{c.tradeTags}</span>{linkedTags.map(tag => <button type="button" key={tag} disabled={busy || tags.includes(tag) || tags.length >= 12} onClick={() => void addTag(tag)}>{tags.includes(tag) ? <Check size={12} /> : '+'} #{tag}</button>)}</div>}
        {failedPatch && <div className="nw-error" role="alert">{c.savedError}<button type="button" disabled={busy} onClick={() => void save(failedPatch)}>{c.retry}</button></div>}
      </div>
      {picker && <TradePicker ids={linkedIds} query={tradesQuery} onClose={() => setPicker(false)} onSave={async ids => {
        const saved = await save({ linkedTradeIds: ids })
        if (saved) setPicker(false)
        return saved
      }} />}
    </details>
  )
}

function TradeSummary({ trade }: { trade: ComputedTrade }) {
  return <><strong>{trade.symbol}</strong><span className={`nw-side is-${trade.side}`}>{trade.side === 'long' ? 'Long' : 'Short'}</span><time>{trade.date}</time><span className="nw-trade-setup">{trade.setup}</span><span className={`nw-trade-r ${trade.rMultiple != null && trade.rMultiple >= 0 ? 'is-up' : 'is-down'}`}>{trade.rMultiple == null ? '—' : `${trade.rMultiple > 0 ? '+' : ''}${trade.rMultiple.toFixed(2)}R`}</span></>
}

function TradePicker({ ids, query, onClose, onSave }: {
  ids: string[]; query: TradesQuery; onClose: () => void; onSave: (ids: string[]) => Promise<boolean>
}) {
  const { lang } = useT()
  const c = notesCopy(lang)
  const [selection, setSelection] = useState(() => new Set(ids))
  const [search, setSearch] = useState('')
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const dialog = useRef<HTMLDivElement>(null)
  useFocusTrap(dialog, true)
  useBodyScrollLock(true)
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && !saving) onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose, saving])
  const visible = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase()
    return [...query.trades].filter(trade => [trade.symbol, trade.date, trade.setup, ...(trade.tags ?? [])].join(' ').toLocaleLowerCase().includes(needle)).sort((a, b) => b.date.localeCompare(a.date))
  }, [query.trades, search])
  return <div className="nw-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !saving) onClose() }}>
    <div className="nw-trade-picker" role="dialog" aria-modal="true" aria-labelledby="nw-trade-picker-title" ref={dialog}>
      <header><div><h2 id="nw-trade-picker-title">{c.linkTrades}</h2><p>{c.linkHint}</p></div><button type="button" className="nw-icon" disabled={saving} aria-label={c.close} onClick={onClose}><X size={18} /></button></header>
      <label className="nw-search"><Search size={16} /><input placeholder={c.tradeSearch} aria-label={c.tradeSearch} value={search} onChange={event => setSearch(event.target.value)} /></label>
      <div className="nw-trade-picker-list">
        {query.loading ? <p className="nw-muted" role="status">…</p> : query.error ? <p className="nw-error" role="alert">{c.tradesError}</p> : visible.length === 0 ? <div className="nw-list-empty"><strong>{c.noTrades}</strong><p>{c.noTradesBody}</p></div> : visible.map(trade => <label key={trade.id} className={`nw-trade-option ${selection.has(trade.id) ? 'is-selected' : ''}`}>
          <input type="checkbox" checked={selection.has(trade.id)} onChange={() => setSelection(previous => { const next = new Set(previous); if (next.has(trade.id)) next.delete(trade.id); else next.add(trade.id); return next })} />
          <span className="nw-checkbox" aria-hidden="true"><Check size={13} strokeWidth={2.5} /></span>
          <span className="nw-trade-option-content"><span className="nw-trade-option-info"><TradeSummary trade={trade} /></span>{!!trade.tags?.length && <span className="nw-muted">{trade.tags.map(tag => `#${tag}`).join('  ')}</span>}</span>
        </label>)}
      </div>
      {failed && <p className="nw-error" role="alert">{c.savedError}</p>}
      <footer><span>{c.selected}: <b>{selection.size}</b></span><button type="button" className="nw-button" onClick={onClose} disabled={saving}>{c.cancel}</button><button type="button" className="nw-button is-primary" disabled={saving || query.loading || query.error} onClick={async () => { setSaving(true); setFailed(false); try { setFailed(!await onSave([...selection])) } catch { setFailed(true) } finally { setSaving(false) } }}>{c.apply}</button></footer>
    </div>
  </div>
}
