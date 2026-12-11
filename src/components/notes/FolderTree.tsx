import { useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, Files, Folder, FolderOpen, FolderPlus, Pencil, Trash2 } from 'lucide-react'
import type { Note, NoteFolder } from '../../lib/notes'
import { folderParent } from '../../lib/noteFolders'
import { useT } from '../../hooks/useT'
import { notesCopy } from './notesWorkspaceCopy'
import { folderCopy } from './folderCopy'

export default function FolderTree({ folders, notes, selected, onSelect, onCreate, onEdit, onDelete, disabled }: {
  folders: NoteFolder[]; notes: Note[]; selected: string; onSelect: (id: string) => void
  onCreate: (parentId: string | null) => void; onEdit: (folder: NoteFolder) => void; onDelete: (folder: NoteFolder) => void; disabled: boolean
}) {
  const { lang } = useT()
  const c = notesCopy(lang), f = folderCopy(lang)
  const [collapsed, setCollapsed] = useState(new Set<string>())
  const { childrenByParent, noteCounts, unfiledCount } = useMemo(() => {
    const childrenByParent = new Map<string | null, NoteFolder[]>()
    for (const folder of folders) {
      const parent = folderParent(folder, folders)
      const children = childrenByParent.get(parent)
      if (children) children.push(folder)
      else childrenByParent.set(parent, [folder])
    }
    const noteCounts = new Map<string, number>()
    let unfiledCount = 0
    for (const note of notes) {
      if (note.folderId) noteCounts.set(note.folderId, (noteCounts.get(note.folderId) ?? 0) + 1)
      else unfiledCount += 1
    }
    return { childrenByParent, noteCounts, unfiledCount }
  }, [folders, notes])
  const tree = (parent: string | null, level: number) => (childrenByParent.get(parent) ?? []).map(folder => {
    const children = (childrenByParent.get(folder.id)?.length ?? 0) > 0
    const open = !collapsed.has(folder.id)
    return <li key={folder.id}>
      <div className={`nw-folder-row ${selected === folder.id ? 'is-active' : ''}`} style={{ paddingLeft: 4 + Math.min(level, 6) * 14 }}>
        {children ? <button type="button" className="nw-folder-chevron" aria-label={`${open ? f.collapse : f.expand}: ${folder.name}`} aria-expanded={open} onClick={() => setCollapsed(previous => { const next = new Set(previous); if (next.has(folder.id)) next.delete(folder.id); else next.add(folder.id); return next })}>{open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}</button> : <span className="nw-folder-chevron" />}
        <button type="button" className="nw-folder-name" aria-current={selected === folder.id ? 'page' : undefined} title={folder.name} onClick={() => onSelect(folder.id)}>{selected === folder.id ? <FolderOpen size={16} style={{ color: folder.color }} /> : <Folder size={16} style={{ color: folder.color }} />}<span>{folder.name}</span><small>{noteCounts.get(folder.id) ?? 0}</small></button>
        <div className="nw-folder-actions">
          <button type="button" disabled={disabled} aria-label={`${f.child}: ${folder.name}`} title={f.child} onClick={() => { setCollapsed(previous => { const next = new Set(previous); next.delete(folder.id); return next }); onCreate(folder.id) }}><FolderPlus size={13} /></button>
          <button type="button" disabled={disabled} aria-label={`${f.edit}: ${folder.name}`} title={f.edit} onClick={() => onEdit(folder)}><Pencil size={12} /></button>
          <button type="button" disabled={disabled} aria-label={`${f.remove}: ${folder.name}`} title={f.remove} onClick={() => onDelete(folder)}><Trash2 size={12} /></button>
        </div>
      </div>
      {children && open && <ul>{tree(folder.id, level + 1)}</ul>}
    </li>
  })
  return <nav className="nw-folder-tree" aria-label={f.folders}>
    <header><strong>{f.folders}</strong><button type="button" className="nw-icon" aria-label={c.newFolder} title={c.newFolder} disabled={disabled} onClick={() => onCreate(null)}><FolderPlus size={15} /></button></header>
    <div className="nw-folder-scroll">
      <button type="button" className={`nw-folder-shortcut ${selected === 'all' ? 'is-active' : ''}`} onClick={() => onSelect('all')}><Files size={15} /><span>{c.all}</span><small>{notes.length}</small></button>
      <button type="button" className={`nw-folder-shortcut ${selected === '' ? 'is-active' : ''}`} onClick={() => onSelect('')}><Folder size={15} /><span>{c.noFolder}</span><small>{unfiledCount}</small></button>
      {folders.length ? <ul>{tree(null, 0)}</ul> : <p className="nw-folders-empty">{f.empty}</p>}
    </div>
  </nav>
}
