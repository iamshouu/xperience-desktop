import { useEffect, useRef, useState } from 'react'
import { BookOpen, ClipboardCheck, LayoutTemplate, Plus, Target, X } from 'lucide-react'
import { useT } from '../../hooks/useT'
import { useFocusTrap } from '../../hooks/useFocusTrap'
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock'
import { createNoteFromTemplate, NOTE_TEMPLATES } from '../../lib/noteWorkspace'
import { notesCopy } from './notesWorkspaceCopy'

export default function NoteTemplates({ onInsert }: { onInsert: (content: string) => void }) {
  const { lang } = useT()
  const c = notesCopy(lang)
  const [open, setOpen] = useState(false)
  const dialog = useRef<HTMLDivElement>(null)
  useFocusTrap(dialog, open)
  useBodyScrollLock(open)
  useEffect(() => {
    if (!open) return
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('keydown', close)
    return () => document.removeEventListener('keydown', close)
  }, [open])
  return <div className="nw-template-control">
    <button type="button" className="nw-button" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)} title={c.templates}><LayoutTemplate size={16} />{c.templates}</button>
    {open && <div className="nw-modal-backdrop" onMouseDown={event => { if (event.currentTarget === event.target) setOpen(false) }}>
      <div ref={dialog} className="nw-template-picker" role="dialog" aria-modal="true" aria-labelledby="nw-templates-title">
        <header><div><h2 id="nw-templates-title">{c.templates}</h2><p>{c.templateHint}</p></div><button type="button" className="nw-icon" aria-label={c.close} onClick={() => setOpen(false)}><X size={18} /></button></header>
        <div className="nw-template-options">{NOTE_TEMPLATES.filter(item => item.id !== 'note').map(item => {
          const Icon = item.id === 'trade-review' ? ClipboardCheck : item.id === 'session-plan' ? Target : BookOpen
          return <button type="button" key={item.id} onClick={() => {
            setOpen(false)
            onInsert(createNoteFromTemplate(item.id, 0, null, lang).content)
          }}><span className="nw-template-symbol"><Icon size={21} /></span><span><strong>{item.title[lang]}</strong><small>{item.description[lang]}</small></span><Plus size={17} aria-label={c.insertTemplate} /></button>
        })}</div>
      </div>
    </div>}
  </div>
}
