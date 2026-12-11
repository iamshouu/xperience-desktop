import { useEffect, useRef, useState } from 'react'
import { Folder, Loader2, Trash2, X } from 'lucide-react'
import { FOLDER_COLORS, FOLDER_NAME_MAX_LENGTH, type NoteFolder } from '../../lib/notes'
import { folderOptions } from '../../lib/noteFolders'
import { useT } from '../../hooks/useT'
import { useFocusTrap } from '../../hooks/useFocusTrap'
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock'
import Select from '../ui/Select'
import { folderCopy } from './folderCopy'

export default function FolderDialog({ folder, folders, parentId, onSave, onDelete, onClose }: {
  folder: NoteFolder | null; folders: NoteFolder[]; parentId: string | null
  onSave: (data: { name: string; color: string; parentId: string | null }) => Promise<void>
  onDelete?: () => void; onClose: () => void
}) {
  const { t, lang } = useT(), c = folderCopy(lang)
  const [name, setName] = useState(folder?.name ?? '')
  const [color, setColor] = useState(folder?.color ?? FOLDER_COLORS[0])
  const [parent, setParent] = useState(folder?.parentId ?? parentId ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const dialog = useRef<HTMLDivElement>(null)
  useFocusTrap(dialog, true)
  useBodyScrollLock(true)
  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape' && !busy) onClose() }
    document.addEventListener('keydown', close)
    return () => document.removeEventListener('keydown', close)
  }, [onClose, busy])
  async function save() {
    if (busy || !name.trim()) return
    setBusy(true); setError(false)
    try { await onSave({ name: name.trim(), color, parentId: parent || null }) }
    catch { setError(true); setBusy(false) }
  }
  return <div className="nw-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !busy) onClose() }}>
    <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="nw-folder-title" className="nw-folder-dialog">
      <header><h2 id="nw-folder-title">{folder ? c.edit : t('notes.folder.create')}</h2><button type="button" className="nw-icon" aria-label={t('common.cancel')} disabled={busy} onClick={onClose}><X size={17} /></button></header>
      <div className="nw-folder-input"><Folder size={27} style={{ color }} /><input data-dialog-initial-focus="true" aria-label={t('notes.folder.namePlaceholder')} placeholder={t('notes.folder.namePlaceholder')} maxLength={FOLDER_NAME_MAX_LENGTH} value={name} disabled={busy} onChange={event => setName(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') void save() }} /></div>
      <div className="nw-folder-parent"><span>{c.parent}</span><fieldset disabled={busy}><Select ariaLabel={c.parent} value={parent} onChange={setParent} options={[{ value: '', label: c.root }, ...folderOptions(folders, folder?.id)]} /></fieldset></div>
      <fieldset className="nw-folder-colors" disabled={busy}><legend>{t('notes.folder.color')}</legend>{FOLDER_COLORS.map(value => <button type="button" key={value} aria-label={value} aria-pressed={color === value} style={{ background: value }} onClick={() => setColor(value)} />)}</fieldset>
      {error && <p className="nw-error" role="alert">{c.error}</p>}
      <footer>{folder && onDelete && <button type="button" className="nw-button is-danger" disabled={busy} onClick={onDelete}><Trash2 size={14} />{t('common.delete')}</button>}<div><button type="button" className="nw-button" disabled={busy} onClick={onClose}>{t('common.cancel')}</button><button type="button" className="nw-button is-primary" disabled={busy || !name.trim()} onClick={() => void save()}>{busy && <Loader2 size={14} className="animate-spin" />}{t('common.save')}</button></div></footer>
    </div>
  </div>
}
