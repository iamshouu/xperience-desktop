import { isReadonlyDemo } from '../../lib/demoSession'
import FolderTree from '../../components/notes/FolderTree'
import { folderCopy } from '../../components/notes/folderCopy'
import { folderOptions, folderRemovalPlan } from '../../lib/noteFolders'
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type ElementType } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowDownToLine, ArrowUpRight, BookOpen, CalendarDays, ChevronLeft, ClipboardCheck, Copy, FileText, Folder, FolderPlus, Link2, Loader2, Maximize2, Minimize2, Pin, Search, SquarePen, SlidersHorizontal, Target, Trash2, X } from 'lucide-react'
import ConfirmDialog from '../../components/ConfirmDialog'
import FolderDialog from '../../components/notes/FolderDialog'
import NoteEditor, { discardNoteDraft } from '../../components/notes/NoteEditor'
import NoteContextPanel from '../../components/notes/NoteContextPanel'
import NoteTemplates from '../../components/notes/NoteTemplates'
import Select from '../../components/ui/Select'
import { notesCopy } from '../../components/notes/notesWorkspaceCopy'
import { useNotebook, type NotebookApi } from '../../hooks/useNotebook'
import { useTradesQuery, type TradesQuery } from '../../hooks/useTrades'
import { newFolder, newId, notePreview, type Note, type NoteFolder, type NoteKind } from '../../lib/notes'
import { createBlankNote, duplicateNotebookNote, filterNotebookNotes, markdownInlineText, NOTE_TEMPLATES, noteAsMarkdown, normalizeNoteTags } from '../../lib/noteWorkspace'
import { localeOf } from '../../lib/i18n'
import { useT } from '../../hooks/useT'
import { resolveStorageUrls } from "../../desktop/media"
import SectionHeader from '../../components/SectionHeader'
import './notesWorkspace.css'

const kindIcons: Record<NoteKind, ElementType> = { note: FileText, 'trade-review': ClipboardCheck, 'session-plan': Target, 'weekly-review': BookOpen }

export default function NotesSection() {
  const notebook = useNotebook()
  const tradesQuery = useTradesQuery()
  return <NotesWorkspace notebook={notebook} tradesQuery={tradesQuery} />
}

// Also renderable with an isolated in-memory notebook for component tests.
export function NotesWorkspace({ notebook, tradesQuery }: { notebook: NotebookApi; tradesQuery: TradesQuery }) {
  const { t, lang } = useT()
  const c = notesCopy(lang)
  const f = folderCopy(lang)
  const navigate = useNavigate()
  const { noteId } = useParams()
  const { folders, notes, loaded, createFolder, updateFolder, removeFolder, createNote, updateNote, removeNote } = notebook
  const [params, setParams] = useSearchParams()
  const modeValue = params.get('mode') ?? 'all'
  const mode = (['all', 'pinned', ...NOTE_TEMPLATES.map(item => item.id)].includes(modeValue) ? modeValue : 'all') as 'all' | 'pinned' | NoteKind
  const folderId = params.get('folder') ?? 'all'
  const query = params.get('q') ?? ''
  const deferredQuery = useDeferredValue(query)
  const tag = params.get('tag') ?? ''
  const sortValue = params.get('sort')
  const sort = sortValue === 'created' || sortValue === 'title' ? sortValue : 'updated'
  const setFilter = useCallback((key: string, value: string) => {
    setParams(previous => {
      const next = new URLSearchParams(previous)
      if (!value && key !== 'folder') next.delete(key)
      else next.set(key, value)
      return next
    }, { replace: true })
  }, [setParams])
  const notePath = (id?: string, next = params) => '/app/notes' + (id ? '/' + encodeURIComponent(id) : '') + (next.size ? '?' + next.toString() : '')
  const [focus, setFocus] = useState(false)
  const [toolsPanel, setToolsPanel] = useState<'folders' | 'filters' | null>(null)
  const toolsRef = useRef<HTMLDivElement>(null)
  const [folderDialog, setFolderDialog] = useState<{ folder: NoteFolder | null; parentId?: string | null } | null>(null)
  const [deletingFolder, setDeletingFolder] = useState<NoteFolder | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  const drafts = useRef(new Map<string, Partial<Note>>())
  const selected = noteId ? notes.find(note => note.id === noteId) ?? null : null
  const availableFolders = useMemo(() => folderOptions(folders), [folders])
  const selectedFolderPath = availableFolders.find(item => item.value === folderId)?.label
  const selectedFolderLabel = folderId === 'all' ? f.folders : selectedFolderPath ?? c.noFolder
  const selectedNoteFolderPath = selected ? availableFolders.find(item => item.value === selected.folderId)?.label : undefined
  const allTags = useMemo(() => {
    const linkedIds = new Set(notes.flatMap(note => note.linkedTradeIds ?? []))
    const values = [...notes.flatMap(note => note.tags ?? []), ...tradesQuery.trades.filter(trade => linkedIds.has(trade.id)).flatMap(trade => trade.tags ?? [])].flatMap(value => normalizeNoteTags([value]))
    return [...new Map(values.map(value => [value.toLocaleLowerCase(), value])).values()].sort((a, b) => a.localeCompare(b))
  }, [notes, tradesQuery.trades])
  const filtered = useMemo(() => filterNotebookNotes(notes, {
    query: deferredQuery, tag: tag || undefined, sort, pinnedOnly: mode === 'pinned',
    kind: mode !== 'all' && mode !== 'pinned' ? mode : undefined,
    ...(folderId === 'all' ? {} : { folderId: folderId || null }),
  }, tradesQuery.trades), [notes, deferredQuery, tag, sort, mode, folderId, tradesQuery.trades])
  const reset = () => setParams({}, { replace: true })
  const kindTitle = (kind?: NoteKind) => (NOTE_TEMPLATES.find(template => template.id === (kind ?? 'note')) ?? NOTE_TEMPLATES[0]).title[lang]
  const hasFilters = query || tag || mode !== 'all' || folderId !== 'all'

  useEffect(() => {
    // Draft overlays are needed only until the notebook has accepted that value.
    for (const note of notes) {
      const draft = drafts.current.get(note.id)
      if (!draft) continue
      if (draft.title === note.title) delete draft.title
      if (draft.content === note.content) delete draft.content
      if (draft.review && JSON.stringify(draft.review) === JSON.stringify(note.review)) delete draft.review
      if (!Object.keys(draft).length) drafts.current.delete(note.id)
    }
  }, [notes])

  useEffect(() => {
    if (loaded && !notebook.error && noteId && !selected && !busy) void navigate({ pathname: '/app/notes', search: params.toString() }, { replace: true })
  }, [loaded, notebook.error, noteId, selected, navigate, busy, params])
  useEffect(() => {
    if (loaded && folderId && folderId !== 'all' && !folders.some(folder => folder.id === folderId)) setFilter('folder', 'all')
  }, [loaded, folders, folderId, setFilter])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setFocus(false); setToolsPanel(null) }
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'f') {
        event.preventDefault(); setFocus(false); requestAnimationFrame(() => searchRef.current?.focus())
      }
    }
    const onOutside = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target : null
      if (target && !toolsRef.current?.contains(target) && !target.closest('[role="listbox"]')) setToolsPanel(null)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onOutside)
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onOutside) }
  }, [])
  const onDraftChange = useCallback((id: string, patch: Partial<Note>) => {
    drafts.current.set(id, { ...drafts.current.get(id), ...patch })
  }, [])
  async function addNote(kind: NoteKind) {
    if (busy) return
    setBusy(true); setError('')
    const note = createBlankNote(kind, notes.length, folderId === 'all' ? null : folderId || null)
    note.pinned = mode === 'pinned'
    try {
      await createNote(note)
      const next = new URLSearchParams(params)
      next.delete('q'); next.delete('tag')
      if (mode !== 'all' && mode !== 'pinned') next.set('mode', kind)
      void navigate(notePath(note.id, next))
    }
    catch { setError(c.createError) }
    finally { setBusy(false) }
  }
  async function duplicate() {
    if (!selected || busy) return
    const source = { ...selected, ...drafts.current.get(selected.id) }
    const clone = duplicateNotebookNote(source, notes.length, c.untitled, c.copySuffix)
    setBusy(true); setError('')
    try { await createNote(clone); void navigate(notePath(clone.id)) }
    catch { setError(c.createError) }
    finally { setBusy(false) }
  }
  async function exportNote() {
    if (!selected) return
    let current = { ...selected, ...drafts.current.get(selected.id) }
    try { current = await resolveStorageUrls(current) }
    catch { setError(c.savedError); return }
    const tradeLines = (current.linkedTradeIds ?? []).map(id => tradesQuery.trades.find(trade => trade.id === id)).filter(trade => trade != null)
      .map(trade => `- ${markdownInlineText(trade.date)} · ${markdownInlineText(trade.symbol)} · ${markdownInlineText(trade.side)} · ${markdownInlineText(trade.setup)}`).join('\n')
    const text = `${noteAsMarkdown(current)}${tradeLines ? `\n\n## ${c.linked}\n\n${tradeLines}\n` : ''}`
    const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }))
    const anchor = document.createElement('a')
    const filename = [...(current.title || 'Xperience-note')].filter(char => char.charCodeAt(0) >= 32).join('').replace(/[<>:"/\\|?*]/g, '').slice(0, 100)
    anchor.href = url; anchor.download = `${filename || 'Xperience-note'}.md`
    anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1500)
  }
  async function saveFolder(data: { name: string; color: string; parentId: string | null }) {
    setError('')
    if (folderDialog?.folder) await updateFolder(folderDialog.folder.id, data)
    else await createFolder({ ...newFolder(folders.length), ...data })
    setFolderDialog(null)
  }
  const tabs: { id: typeof mode; text: string; Icon: ElementType }[] = [
    { id: 'all', text: c.all, Icon: FileText }, { id: 'trade-review', text: c.reviews, Icon: ClipboardCheck },
    { id: 'session-plan', text: c.plans, Icon: Target }, { id: 'weekly-review', text: c.weekly, Icon: BookOpen }, { id: 'pinned', text: c.pinned, Icon: Pin },
  ]
  return <div className={`nw-page pt-14 ${focus && selected ? 'is-focused' : ''}`}>
    <SectionHeader title={t('notes.title')} actions={<>
      <div className="nw-toolbar-tools" ref={toolsRef}>
        <label className="nw-search nw-toolbar-search"><Search size={15} /><input ref={searchRef} aria-label={c.search} placeholder={lang === 'ru' ? 'Поиск заметок' : lang === 'uk' ? 'Пошук нотаток' : 'Search notes'} value={query} onChange={event => setFilter('q', event.target.value)} />{query && <button type="button" className="nw-icon" aria-label={c.reset} onClick={() => setFilter('q', '')}><X size={13} /></button>}</label>
        <div className="nw-toolbar-popover">
          <button type="button" className={`nw-button nw-folder-trigger ${toolsPanel === 'folders' ? 'is-active' : ''}`} title={selectedFolderLabel} aria-haspopup="true" aria-controls="nw-folders-menu" aria-expanded={toolsPanel === 'folders'} onClick={() => setToolsPanel(toolsPanel === 'folders' ? null : 'folders')}><Folder size={16} /><span className="nw-folder-trigger-label">{selectedFolderLabel}</span></button>
          {toolsPanel === 'folders' && <div id="nw-folders-menu" className="nw-folders-popover"><FolderTree folders={folders} notes={notes} selected={folderId} disabled={isReadonlyDemo() || (!loaded || busy)} onSelect={id => {
            const next = new URLSearchParams(params); next.set('folder', id); next.delete('q'); next.delete('tag'); setToolsPanel(null); void navigate(notePath(undefined, next))
          }} onCreate={parentId => { setToolsPanel(null); setFolderDialog({ folder: null, parentId }) }} onEdit={folder => { setToolsPanel(null); setFolderDialog({ folder }) }} onDelete={folder => { setToolsPanel(null); setDeletingFolder(folder) }} /></div>}
        </div>
        <div className="nw-toolbar-popover">
          <button type="button" className={`nw-button ${toolsPanel === 'filters' || tag || sort !== 'updated' ? 'is-active' : ''}`} aria-label={lang === 'ru' ? 'Фильтры и сортировка' : lang === 'uk' ? 'Фільтри та сортування' : 'Filters and sorting'} title={c.sort} aria-haspopup="true" aria-controls="nw-filters-menu" aria-expanded={toolsPanel === 'filters'} onClick={() => setToolsPanel(toolsPanel === 'filters' ? null : 'filters')}><SlidersHorizontal size={16} />{(tag || sort !== 'updated') && <span className="nw-filter-count">{Number(!!tag) + Number(sort !== 'updated')}</span>}</button>
          {toolsPanel === 'filters' && <div id="nw-filters-menu" className="nw-filters-popover">
            <div><span>{c.sort}</span><Select className="nw-select" ariaLabel={c.sort} value={sort} onChange={value => setFilter('sort', value)} options={[{ value: 'updated', label: c.updated }, { value: 'created', label: c.created }, { value: 'title', label: c.alphabet }]} /></div>
            {allTags.length > 0 && <div><span>{c.tags}</span><Select className="nw-select" ariaLabel={c.tags} value={tag} onChange={value => setFilter('tag', value)} options={[{ value: '', label: c.tags }, ...allTags.map(value => ({ value, label: '#' + value }))]} /></div>}
            <button type="button" className="nw-button" onClick={() => { const next = new URLSearchParams(params); next.delete('tag'); next.delete('sort'); setParams(next, { replace: true }) }}>{c.reset}</button>
          </div>}
        </div>
      </div>

      <button type="button" className="nw-button" aria-label={c.newFolder} disabled={isReadonlyDemo() || (!loaded || busy)} onClick={() => setFolderDialog({ folder: null, parentId: folderId === 'all' ? null : folderId || null })}><FolderPlus size={16} /><span className="nw-hide-mobile">{c.newFolder}</span></button>
      <button type="button" className="nw-button is-primary" onClick={() => void addNote(mode === 'all' || mode === 'pinned' ? 'note' : mode)} disabled={isReadonlyDemo() || (busy || !loaded)}><SquarePen size={16} />{c.create}</button>
    </>} />
    <nav className="xp-tabs nw-modes" aria-label={c.library}>{tabs.map(({ id, text, Icon }) => <button type="button" key={id} aria-pressed={mode === id} className={mode === id ? 'is-active' : ''} onClick={() => { const next = new URLSearchParams(params); next.set('mode', id); void navigate(notePath(undefined, next), { replace: true }) }}><Icon size={15} /><span>{text}</span><b>{id === 'all' ? notes.length : id === 'pinned' ? notes.filter(note => note.pinned).length : notes.filter(note => note.kind === id).length}</b></button>)}</nav>
    {error && <div className="nw-error" role="alert">{error}<button className="nw-icon" type="button" onClick={() => setError('')} aria-label={c.close}><X size={14} /></button></div>}
    {notebook.error && <div className="nw-error" role="alert">{c.syncError}<button type="button" disabled={busy} onClick={() => {
      setBusy(true)
      void notebook.retrySave().then(() => notebook.retryLoad()).catch(() => setError(c.savedError)).finally(() => setBusy(false))
    }}>{c.retry}</button></div>}
    <div className={`nw-workspace ${noteId ? 'has-selection' : ''}`}>
      <aside className="nw-library" aria-label={c.library}>
        <div className="nw-library-heading"><strong title={selectedFolderPath}>{folderId === 'all' ? c.all : selectedFolderPath ?? c.noFolder}</strong><span>{filtered.length}</span></div>
        <div className="nw-note-list" aria-busy={query !== deferredQuery}>
          {!loaded ? <div className="nw-list-empty" role="status"><Loader2 className="animate-spin" size={21} /></div> : filtered.length === 0 ? <div className="nw-list-empty"><Search size={23} /><strong>{hasFilters ? c.noResults : c.noNotes}</strong><p>{hasFilters ? c.noResultsBody : c.noNotesBody}</p>{hasFilters && <button type="button" className="nw-button" onClick={reset}>{c.reset}</button>}</div> : filtered.map(note => {
            const Icon = kindIcons[note.kind ?? 'note'] ?? FileText
            return <button className={`nw-note-row ${note.id === noteId ? 'is-active' : ''}`} type="button" key={note.id} aria-current={note.id === noteId ? 'page' : undefined} onClick={() => void navigate(notePath(note.id))}>
              <span className="nw-note-title" title={note.title.trim() || c.untitled}><Icon size={15} /><strong>{note.title.trim() || c.untitled}</strong>{note.pinned && <Pin size={12} />}</span><p title={normalizeNoteTags(note.tags ?? []).map(tag => '#' + tag).join(' · ')}>{notePreview(note) || c.emptyPreview}</p>
              <span className="nw-note-meta"><time>{new Date(note.updatedAt).toLocaleDateString(localeOf(lang), { day: 'numeric', month: 'short' })}</time>{!!note.linkedTradeIds?.length && <span><Link2 size={12} />{note.linkedTradeIds.length}</span>}</span>
            </button>
          })}
        </div>
        <button type="button" className="nw-library-new" disabled={isReadonlyDemo() || (busy || !loaded)} onClick={() => void addNote(mode === 'all' || mode === 'pinned' ? 'note' : mode)}><SquarePen size={15} />{c.create}<span>+</span></button>
      </aside>
      <main className="nw-document">
        {selected ? <>
          <div className="nw-document-bar">
            <button className="nw-icon nw-mobile-back" type="button" onClick={() => void navigate(notePath())} aria-label={c.back}><ChevronLeft size={18} /></button>
            <span className="nw-document-kind" title={selectedNoteFolderPath}>{selectedNoteFolderPath ?? c.noFolder} · {kindTitle(selected.kind)}</span>
            <div className="nw-document-actions">
              <button type="button" className={`nw-icon ${selected.pinned ? 'is-active' : ''}`} aria-pressed={!!selected.pinned} aria-label={selected.pinned ? c.unpin : c.pin} title={selected.pinned ? c.unpin : c.pin} onClick={() => { void updateNote(selected.id, { pinned: !selected.pinned }).catch(() => setError(c.savedError)) }} disabled={isReadonlyDemo()}><Pin size={16} /></button>
              <button type="button" className="nw-icon" aria-label={c.duplicate} title={c.duplicate} disabled={isReadonlyDemo() || (busy)} onClick={() => void duplicate()}><Copy size={16} /></button>
              <button type="button" className="nw-icon" aria-label={c.export} title={c.export} onClick={exportNote}><ArrowDownToLine size={16} /></button>
              <button type="button" className="nw-icon" aria-pressed={focus} aria-label={focus ? c.unfocus : c.focus} title={focus ? c.unfocus : c.focus} onClick={() => setFocus(!focus)}>{focus ? <Minimize2 size={16} /> : <Maximize2 size={16} />}</button>
              <button type="button" className="nw-icon is-danger" aria-label={c.remove} title={c.remove} onClick={() => setDeleting(true)} disabled={isReadonlyDemo()}><Trash2 size={16} /></button>
            </div>
          </div>
          <NoteDocument key={selected.id} note={selected} folders={folders} tradesQuery={tradesQuery} updateNote={updateNote} onDraftChange={onDraftChange} />
        </> : <div className="nw-welcome"><div className="nw-welcome-content"><h2>{f.start}</h2><p>{f.startBody}</p><div className="nw-templates">{NOTE_TEMPLATES.map(template => {
          const Icon = template.id === 'weekly-review' ? CalendarDays : kindIcons[template.id]
          return <button type="button" key={template.id} disabled={isReadonlyDemo() || (busy || !loaded)} onClick={() => void addNote(template.id)}><Icon size={22} /><strong>{template.title[lang]}</strong><span>{template.description[lang]}</span><ArrowUpRight size={16} className="nw-template-arrow" /></button>
        })}</div></div></div>}
      </main>
    </div>
    {folderDialog && <FolderDialog key={folderDialog.folder?.id ?? ('new-' + folderDialog.parentId)} folder={folderDialog.folder} folders={folders} parentId={folderDialog.parentId ?? null} onSave={saveFolder} onClose={() => setFolderDialog(null)} onDelete={folderDialog.folder ? () => { setDeletingFolder(folderDialog.folder); setFolderDialog(null) } : undefined} />}
    <ConfirmDialog open={!!deletingFolder} tone="danger" title={f.remove} message={deletingFolder ? '«' + deletingFolder.name + '». ' + f.removeBody : ''} confirmLabel={c.delete} busy={busy} onCancel={() => { if (!busy) setDeletingFolder(null) }} onConfirm={() => {
      if (!deletingFolder || busy) return
      const { id } = deletingFolder
      const { parentId } = folderRemovalPlan(id, folders)
      setBusy(true); setError('')
      void removeFolder(id).then(() => {
        setDeletingFolder(null)
        if (folderId === id) setFilter('folder', parentId ?? '')
      }).catch(() => { setDeletingFolder(null); setError(f.error) }).finally(() => setBusy(false))
    }} />
    <ConfirmDialog open={deleting} tone="danger" title={c.deleteTitle} message={c.deleteBody} confirmLabel={c.delete} busy={busy} onCancel={() => setDeleting(false)} onConfirm={() => {
      if (!selected) return
      const id = selected.id
      setBusy(true)
      void Promise.resolve(removeNote(id)).then(() => { discardNoteDraft(id); drafts.current.delete(id); setDeleting(false); void navigate(notePath()) }).catch(() => setError(c.savedError)).finally(() => setBusy(false))
    }} />
  </div>
}

function NoteDocument({ note, folders, tradesQuery, updateNote, onDraftChange }: {
  note: Note; folders: NoteFolder[]; tradesQuery: TradesQuery; updateNote: NotebookApi['updateNote']; onDraftChange: (id: string, patch: Partial<Note>) => void
}) {
  const { lang } = useT()
  const c = notesCopy(lang)
  const [error, setError] = useState('')
  const onChange = useCallback((patch: Partial<Note>) => updateNote(note.id, patch), [note.id, updateNote])
  const [template, setTemplate] = useState<{ id: string; content: string } | null>(null)
  return <div className="nw-document-scroll"><div className="nw-document-inner">
    <div className="nw-properties">
      <div className="nw-property"><span>{c.type}</span><Select className="nw-select" ariaLabel={c.type} value={note.kind ?? 'note'} onChange={value => { void onChange({ kind: value as NoteKind }).catch(() => setError(c.savedError)) }} options={NOTE_TEMPLATES.map(item => ({ value: item.id, label: item.title[lang] }))} disabled={isReadonlyDemo()} /></div>
      <div className="nw-property"><span>{c.folder}</span><Select className="nw-select" ariaLabel={c.folder} value={note.folderId ?? ''} onChange={value => { void onChange({ folderId: value || null }).catch(() => setError(c.savedError)) }} options={[{ value: '', label: c.noFolder }, ...folderOptions(folders)]} disabled={isReadonlyDemo()} /></div>
      {!isReadonlyDemo() && <NoteTemplates onInsert={content => setTemplate({ id: newId(), content })} />}
    </div>
    {error && <p className="nw-error" role="alert">{error}</p>}
    <NoteEditor key={note.id} note={note} onChange={onChange} onDraftChange={onDraftChange} template={template} context={<>
      <NoteContextPanel note={note} tradesQuery={tradesQuery} onChange={onChange} />
    </>} />
  </div></div>
}
