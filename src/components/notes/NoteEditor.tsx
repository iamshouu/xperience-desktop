import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import {
  Bold, Italic, Link2,
  Strikethrough, Check, CheckCheck, Highlighter,
  Quote, RotateCcw, Type, X,
} from 'lucide-react'
import { useEditor, useEditorState, EditorContent, type Editor } from '@tiptap/react'
import { isReadonlyDemo } from '../../lib/demoSession'
import { BubbleMenu } from '@tiptap/react/menus'
import StarterKit from '@tiptap/starter-kit'
import Placeholder from '@tiptap/extension-placeholder'
import { NodeSelection, TextSelection } from '@tiptap/pm/state'
import TaskList from '@tiptap/extension-task-list'
import TaskItem from '@tiptap/extension-task-item'
import Link from '@tiptap/extension-link'
import { TextStyle } from '@tiptap/extension-text-style'
import Color from '@tiptap/extension-color'
import Highlight from '@tiptap/extension-highlight'
import { ResizableImage } from '../system/ImageBlock'
import { SlashCommand, buildSlashCommands } from '../system/SlashCommand'
import { TrailingNode } from '../system/trailingNode'
import BlockMenu from '../system/BlockMenu'
import { NOTE_TITLE_MAX_LENGTH, type Note } from '../../lib/notes'
import { canonicalizeStorageUrls, deleteStored, uploadImage } from "../../desktop/media"
import { safeRichTextUrl } from '../../lib/externalUrls'
import { useT } from '../../hooks/useT'
import { getCurrentUser } from "../../desktop/identity"
import './noteEditor.css'

export type NoteSaveState = 'idle' | 'pending' | 'saving' | 'saved' | 'error'
export type NoteDraft = Pick<Note, 'title' | 'content'>

const COPY = {
  ru: {
    toolbar: 'Форматирование заметки', bold: 'Жирный', italic: 'Курсив', strike: 'Зачёркнутый', code: 'Код',
    h1: 'Заголовок 1', h2: 'Заголовок 2', bullet: 'Список', ordered: 'Нумерованный список', tasks: 'Чек-лист',
    quote: 'Цитата', image: 'Добавить скриншот', link: 'Ссылка', undo: 'Отменить', redo: 'Повторить',
    textColor: 'Цвет текста', highlight: 'Маркер', resetColor: 'Сбросить цвет', resetHighlight: 'Убрать маркер',
    blue: 'Синий', green: 'Зелёный', amber: 'Жёлтый', rose: 'Розовый', purple: 'Фиолетовый',
    idle: '', pending: 'Есть несохранённые изменения', saving: 'Сохраняем…', saved: 'Сохранено',
    error: 'Не сохранено — черновик остаётся в этой вкладке', retry: 'Повторить сохранение',
    hint: 'Выделите текст, чтобы подчеркнуть главное. Введите / для быстрого добавления блока.',
    close: 'Закрыть', imageSaving: 'Загружаем скриншот…', invalidLink: 'Укажите ссылку https://, http:// или mailto:',
  },
  en: {
    toolbar: 'Note formatting', bold: 'Bold', italic: 'Italic', strike: 'Strikethrough', code: 'Code',
    h1: 'Heading 1', h2: 'Heading 2', bullet: 'Bulleted list', ordered: 'Numbered list', tasks: 'Checklist',
    quote: 'Quote', image: 'Add screenshot', link: 'Link', undo: 'Undo', redo: 'Redo',
    textColor: 'Text color', highlight: 'Highlight', resetColor: 'Reset color', resetHighlight: 'Clear highlight',
    blue: 'Blue', green: 'Green', amber: 'Yellow', rose: 'Pink', purple: 'Purple',
    idle: '', pending: 'Unsaved changes', saving: 'Saving…', saved: 'Saved',
    error: 'Not saved — your draft stays in this tab', retry: 'Retry saving',
    hint: 'Select text to bring out what matters. Type / to quickly add a block.',
    close: 'Close', imageSaving: 'Uploading screenshot…', invalidLink: 'Use an https://, http:// or mailto: link',
  },
  uk: {
    toolbar: 'Форматування нотатки', bold: 'Жирний', italic: 'Курсив', strike: 'Закреслений', code: 'Код',
    h1: 'Заголовок 1', h2: 'Заголовок 2', bullet: 'Список', ordered: 'Нумерований список', tasks: 'Чекліст',
    quote: 'Цитата', image: 'Додати скриншот', link: 'Посилання', undo: 'Скасувати', redo: 'Повторити',
    textColor: 'Колір тексту', highlight: 'Маркер', resetColor: 'Скинути колір', resetHighlight: 'Прибрати маркер',
    blue: 'Синій', green: 'Зелений', amber: 'Жовтий', rose: 'Рожевий', purple: 'Фіолетовий',
    idle: '', pending: 'Є незбережені зміни', saving: 'Зберігаємо…', saved: 'Збережено',
    error: 'Не збережено — чернетка залишається в цій вкладці', retry: 'Повторити збереження',
    hint: 'Виділіть текст, щоб підкреслити головне. Введіть / для швидкого додавання блока.',
    close: 'Закрити', imageSaving: 'Завантажуємо скриншот…', invalidLink: 'Вкажіть посилання https://, http:// або mailto:',
  },
}
type EditorCopy = typeof COPY.en
type DraftSnapshot = NoteDraft & { status: NoteSaveState }
type DraftSession = {
  id: string
  owner: string
  key: string
  snapshot: DraftSnapshot
  revision: number
  savedRevision: number
  timer: ReturnType<typeof setTimeout> | null
  saving: Promise<void> | null
  listeners: Set<() => void>
  disposed: boolean
  onChange: Props['onChange']
  onDraftChange?: Props['onDraftChange']
  onSaveStateChange?: Props['onSaveStateChange']
}

// Keep failed/in-flight drafts across note switches, in memory and per owner.
const draftSessions = new Map<string, DraftSession>()
let draftGuardsAttached = false

function unsavedSessions() {
  const owner = getCurrentUser()?.uid ?? ''
  return [...draftSessions.values()].filter((session) => session.owner === owner && !session.disposed && session.revision > session.savedRevision)
}

function guardDraftUnload(event: BeforeUnloadEvent) {
  const pending = unsavedSessions()
  if (!pending.length) return
  pending.forEach((session) => { void flushDraft(session) })
  event.preventDefault()
  event.returnValue = ''
}

function retryDraftsOnline() { unsavedSessions().forEach((session) => { void flushDraft(session) }) }
function flushHiddenDrafts() { if (document.visibilityState === 'hidden') retryDraftsOnline() }

function updateDraftGuards() {
  const needed = unsavedSessions().length > 0
  if (needed === draftGuardsAttached) return
  draftGuardsAttached = needed
  if (needed) {
    window.addEventListener('beforeunload', guardDraftUnload)
    window.addEventListener('online', retryDraftsOnline)
    document.addEventListener('visibilitychange', flushHiddenDrafts)
  } else {
    window.removeEventListener('beforeunload', guardDraftUnload)
    window.removeEventListener('online', retryDraftsOnline)
    document.removeEventListener('visibilitychange', flushHiddenDrafts)
  }
}

function releaseSession(session: DraftSession) {
  if (session.listeners.size === 0 && session.revision === session.savedRevision && draftSessions.get(session.key) === session) draftSessions.delete(session.key)
  updateDraftGuards()
}

// The draft controller intentionally lives beside its editor so hot reload can
// preserve in-memory drafts while this module is being developed.
// eslint-disable-next-line react-refresh/only-export-components
export function discardNoteDraft(noteId: string): void {
  const key = `${getCurrentUser()?.uid ?? ''}:${noteId}`
  const session = draftSessions.get(key)
  if (!session) return
  session.disposed = true
  if (session.timer) clearTimeout(session.timer)
  draftSessions.delete(key)
  updateDraftGuards()
}

function createSession(note: Note, onChange: Props['onChange']): DraftSession {
  const owner = getCurrentUser()?.uid ?? ''
  for (const [oldKey, session] of draftSessions) {
    if (session.owner !== owner) {
      session.disposed = true
      if (session.timer) clearTimeout(session.timer)
      draftSessions.delete(oldKey)
    }
  }
  const key = `${owner}:${note.id}`
  const cached = draftSessions.get(key)
  if (cached) return cached
  return {
    id: note.id, owner, key, snapshot: { title: note.title, content: note.content || '', status: 'idle' },
    revision: 0, savedRevision: 0, timer: null, saving: null, listeners: new Set(), disposed: false, onChange,
  }
}

function publishDraft(session: DraftSession, patch: Partial<DraftSnapshot>) {
  if (session.disposed) return
  const previousStatus = session.snapshot.status
  session.snapshot = { ...session.snapshot, ...patch }
  session.listeners.forEach((listener) => listener())
  if (session.snapshot.status !== previousStatus) session.onSaveStateChange?.(session.id, session.snapshot.status)
}

function flushDraft(session: DraftSession): Promise<void> {
  if (isReadonlyDemo()) return Promise.resolve()
  if (session.timer) clearTimeout(session.timer)
  session.timer = null
  if (session.disposed || session.revision === session.savedRevision) return Promise.resolve()
  if (session.saving) return session.saving
  session.saving = (async () => {
    while (!session.disposed && session.revision > session.savedRevision) {
      // An unmount flush must never write as another signed-in user.
      if ((getCurrentUser()?.uid ?? '') !== session.owner) return
      const revision = session.revision
      const { title, content } = session.snapshot
      publishDraft(session, { status: 'saving' })
      try {
        await session.onChange({ title, content })
      } catch {
        publishDraft(session, { status: 'error' })
        return
      }
      session.savedRevision = revision
      publishDraft(session, { status: session.revision === revision ? 'saved' : 'pending' })
    }
  })().finally(() => {
    session.saving = null
    releaseSession(session)
  })
  return session.saving
}

function changeDraft(session: DraftSession, patch: Partial<NoteDraft>) {
  if (isReadonlyDemo()) return
  if (session.disposed) return
  const { title, content } = { ...session.snapshot, ...patch }
  if (title === session.snapshot.title && content === session.snapshot.content) return
  session.revision += 1
  draftSessions.set(session.key, session)
  updateDraftGuards()
  publishDraft(session, { title, content, status: 'pending' })
  session.onDraftChange?.(session.id, { title, content })
  if (session.timer) clearTimeout(session.timer)
  session.timer = setTimeout(() => { void flushDraft(session) }, 600)
}

function canApplyRemoteDraft(session: DraftSession): boolean {
  return !session.disposed && session.revision === session.savedRevision
}

function updateDraftCallbacks(session: DraftSession, callbacks: Pick<DraftSession, 'onChange' | 'onDraftChange' | 'onSaveStateChange'>): void {
  session.onChange = callbacks.onChange
  session.onDraftChange = callbacks.onDraftChange
  session.onSaveStateChange = callbacks.onSaveStateChange
}

interface Props {
  note: Note
  onChange: (patch: Partial<Note>) => void | Promise<void>
  onDraftChange?: (noteId: string, patch: NoteDraft) => void
  onSaveStateChange?: (noteId: string, state: NoteSaveState) => void
  template?: { id: string; content: string } | null
  context?: React.ReactNode
}

export default function NoteEditor(props: Props) {
  return <fieldset disabled={isReadonlyDemo()} className="contents"><NoteEditorInstance key={`${isReadonlyDemo() ? '__demo__' : getCurrentUser()?.uid ?? ''}:${props.note.id}`} {...props} /></fieldset>
}

function NoteEditorInstance({ note, onChange, onDraftChange, onSaveStateChange, context, template }: Props) {
  const { t, lang } = useT()
  const c = COPY[lang]
  const [session] = useState(() => createSession(note, onChange))
  // The instance is keyed by owner + note ID, so these target only this note.
  useEffect(() => {
    updateDraftCallbacks(session, { onChange, onDraftChange, onSaveStateChange })
  }, [session, onChange, onDraftChange, onSaveStateChange])
  const subscribe = useCallback((listener: () => void) => {
    session.listeners.add(listener)
    return () => { session.listeners.delete(listener) }
  }, [session])
  const getSnapshot = useCallback(() => session.snapshot, [session])
  const draft = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  const activeRef = useRef(true)
  const [uploads, setUploads] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const fileInputId = useId()
  const [handle, setHandle] = useState<{ top: number; left: number; pos: number } | null>(null)
  const [blockMenu, setBlockMenu] = useState<{ pos: number; x: number; y: number } | null>(null)

  const editorRef = useRef<Editor | null>(null)
  const openImagePicker = useCallback(() => document.getElementById(fileInputId)?.click(), [fileInputId])
  const insertImageFile = useCallback(async (file: File) => {
    const targetEditor = editorRef.current
    if (!targetEditor || targetEditor.isDestroyed) return
    setError(null)
    setUploads((count) => count + 1)
    try {
      const { url, path } = await uploadImage(file, session.id)
      if (activeRef.current && !targetEditor.isDestroyed && !session.disposed) {
        const inserted = targetEditor.chain().focus().setImage({ src: url }).run()
        if (!inserted) await deleteStored(path)
      } else {
        await deleteStored(path)
      }
    } catch (e) {
      const msg = e instanceof Error && e.message === 'image-too-large'
        ? t('sce.errImageTooLarge')
        : t('sce.errImageAdd')
      if (activeRef.current) setError(msg)
    } finally {
      if (activeRef.current) setUploads((count) => Math.max(0, count - 1))
    }
  }, [session, t])

  const editor = useEditor({
    editable: !isReadonlyDemo(),
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] }, link: false, trailingNode: false }),
      Placeholder.configure({ placeholder: t('notes.placeholder') }),
      ResizableImage.configure({ inline: false, allowBase64: false }),
      TrailingNode,
      TaskList,
      TaskItem.configure({ nested: true }),
      Link.configure({
        openOnClick: false,
        autolink: true,
        HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' },
        isAllowedUri: (url, { defaultValidate }) => defaultValidate(url) && safeRichTextUrl(url) !== null,
      }),
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      SlashCommand.configure({ commands: buildSlashCommands(t, openImagePicker) }),
    ],
    content: session.snapshot.content,
    editorProps: {
      attributes: { class: 'tiptap min-h-[40vh]' },
      handlePaste: (_view, event) => {
        const files = Array.from(event.clipboardData?.files ?? []).filter((f) => f.type.startsWith('image/'))
        if (files.length === 0) return false
        event.preventDefault()
        files.forEach((f) => void insertImageFile(f))
        return true
      },
      handleDrop: (_view, event) => {
        const files = Array.from((event).dataTransfer?.files ?? []).filter((f) => f.type.startsWith('image/'))
        if (files.length === 0) return false
        event.preventDefault()
        files.forEach((f) => void insertImageFile(f))
        return true
      },
    },
    onUpdate: ({ editor, transaction }) => {
      // A selection-only transaction may append a trailing paragraph. Merely
      // opening/clicking a note is not a user edit and must not trigger a write.
      if (!transaction.docChanged) return
      changeDraft(session, { content: editor.getHTML() })
    },
  })

  useEffect(() => {
    editorRef.current = editor
    return () => { if (editorRef.current === editor) editorRef.current = null }
  }, [editor])
  const insertedTemplate = useRef<string | null>(null)
  useEffect(() => {
    if (!editor || !template || insertedTemplate.current === template.id) return
    insertedTemplate.current = template.id
    // Append through an editor transaction: preserve unsaved typing and undo.
    editor.chain().focus().insertContentAt(editor.state.doc.content.size, template.content).run()
  }, [editor, template])

  useEffect(() => {
    if (!editor) return
    const onClick = (e: MouseEvent) => {
      const el = e.target instanceof Element ? e.target : null
      if (el?.closest('.tiptap-image-box, .note-format-tools, .note-bubble')) return
      const sel = editor.state.selection
      if (sel instanceof NodeSelection) {
        const pos = Math.min(sel.from, editor.state.doc.content.size)
        editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, pos)))
      }
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [editor])

  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const cancelHide = useCallback(() => {
    if (hideTimer.current) { clearTimeout(hideTimer.current); hideTimer.current = null }
  }, [])
  const scheduleHide = useCallback(() => {
    cancelHide()
    hideTimer.current = setTimeout(() => setHandle(null), 400)
  }, [cancelHide, setHandle])
  useEffect(() => {
    if (!editor) return
    const dom = editor.view.dom
    const onMove = (e: MouseEvent) => {
      cancelHide()
      const rect = dom.getBoundingClientRect()
      const x = Math.min(Math.max(e.clientX, rect.left + 6), rect.right - 6)
      const at = editor.view.posAtCoords({ left: x, top: e.clientY })
      if (!at) return
      let blockPos: number
      try { blockPos = editor.state.doc.resolve(at.pos).before(1) } catch { return }
      const dn = editor.view.nodeDOM(blockPos)
      const el = dn && dn.nodeType === 1 ? (dn as HTMLElement) : ((dn as ChildNode | null)?.parentElement ?? null)
      if (!el) return
      const br = el.getBoundingClientRect()
      setHandle({ top: br.top + 2, left: rect.left - 26, pos: blockPos })
    }
    dom.addEventListener('mousemove', onMove)
    dom.addEventListener('mouseleave', scheduleHide)
    return () => {
      dom.removeEventListener('mousemove', onMove)
      dom.removeEventListener('mouseleave', scheduleHide)
      cancelHide()
    }
  }, [editor, cancelHide, scheduleHide])

  useEffect(() => {
    // Refresh a clean editor, including after its first successful save. A
    // delayed cloud echo must never replace pending or failed local input.
    if (!editor || !canApplyRemoteDraft(session)) return
    if (session.snapshot.title !== note.title || session.snapshot.content !== note.content) {
      const contentChanged = canonicalizeStorageUrls(session.snapshot.content) !== canonicalizeStorageUrls(note.content || '')
      publishDraft(session, { title: note.title, content: note.content || '' })
      // A saved URL's canonical form and a title-only echo do not change the
      // document. Rebuilding it here remounted every screenshot and lost focus.
      if (contentChanged) editor.commands.setContent(note.content || '', { emitUpdate: false })
    }
  }, [editor, note.title, note.content, session])

  useEffect(() => {
    activeRef.current = true
    return () => {
      activeRef.current = false
      void flushDraft(session).then(() => releaseSession(session))
    }
  }, [session])

  return (
    <div className="note-rich-editor pb-16">
      <input
        value={draft.title}
        onChange={(e) => changeDraft(session, { title: e.target.value })}
        aria-label={t('notes.titlePlaceholder')}
        placeholder={t('notes.titlePlaceholder')}
        maxLength={NOTE_TITLE_MAX_LENGTH}
        className="w-full bg-transparent text-[26px] font-semibold tracking-tight text-ink-50 placeholder:text-ink-500 focus:outline-none sm:text-[30px]"
      />

      {(draft.status !== 'idle' || uploads > 0) && <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-[12px] text-ink-300" aria-live="polite">
        <span className={`flex items-center gap-1.5 ${draft.status === 'error' ? 'text-down' : ''}`}>
          {draft.status === 'saved' ? <CheckCheck size={14} /> : <span className="h-1.5 w-1.5 rounded-sm bg-current opacity-60" />}{c[draft.status]}
        </span>
        {draft.status === 'error' && <button type="button" onClick={() => { void flushDraft(session) }} className="flex items-center gap-1 rounded-md border border-current/20 px-2 py-1 text-ink-100"><RotateCcw size={12} />{c.retry}</button>}
        {uploads > 0 && <span>{c.imageSaving}</span>}
      </div>}
      {context}
      {error && <div role="alert" className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-down/25 bg-down/5 px-3 py-2.5 text-[13px] text-down"><span>{error}</span><button type="button" aria-label={c.close} onClick={() => setError(null)}><X size={15} /></button></div>}

      <div
        className="relative mt-5"
        onMouseDown={(e) => {
          if (!editor) return
          const el = e.target as HTMLElement
          if (el === e.currentTarget) {
            e.preventDefault()
            editor.chain().focus().setTextSelection(editor.state.doc.content.size).run()
          }
        }}
      >
        {editor && !isReadonlyDemo() && <BubbleBar editor={editor} c={c} onError={setError} />}
        {editor && handle && !isReadonlyDemo() && (
          <button
            type="button"
            className="tiptap-drag-handle"
            style={{ position: 'fixed', top: handle.top, left: handle.left, zIndex: 40 }}
            aria-label={t('sce.bm.options')}
            title={t('sce.bm.options')}
            onMouseEnter={cancelHide}
            onMouseLeave={scheduleHide}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setBlockMenu({ pos: handle.pos, x: handle.left + 26, y: handle.top })}
          >
            ⠿
          </button>
        )}
        <EditorContent editor={editor} />
        {blockMenu && editor && (
          <BlockMenu
            editor={editor}
            pos={blockMenu.pos}
            anchor={{ x: blockMenu.x, y: blockMenu.y }}
            onClose={() => setBlockMenu(null)}
          />
        )}
      </div>

      <input
        id={fileInputId}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) void insertImageFile(f)
          e.currentTarget.value = ''
        }}
      />

    </div>
  )
}


function useFormatting(editor: Editor) {
  return useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor.isActive('bold'),
      italic: editor.isActive('italic'),
      strike: editor.isActive('strike'),
      code: editor.isActive('code'),
      h1: editor.isActive('heading', { level: 1 }),
      h2: editor.isActive('heading', { level: 2 }),
      bullet: editor.isActive('bulletList'),
      ordered: editor.isActive('orderedList'),
      link: editor.isActive('link'),
      tasks: editor.isActive('taskList'),
      quote: editor.isActive('blockquote'),
      undo: editor.can().undo(),
      redo: editor.can().redo(),
      color: editor.getAttributes('textStyle').color as string | undefined,
      highlight: editor.getAttributes('highlight').color as string | undefined,
    }),
  })
}

function editLink(editor: Editor, c: EditorCopy, onError: (error: string) => void) {
  const previous = editor.getAttributes('link').href as string | undefined
  const url = window.prompt(c.link, previous ?? 'https://')
  if (url === null) return
  if (!url.trim()) { editor.chain().focus().extendMarkRange('link').unsetLink().run(); return }
  const safeUrl = safeRichTextUrl(url)
  if (!safeUrl) { onError(c.invalidLink); return }
  editor.chain().focus().extendMarkRange('link').setLink({ href: safeUrl }).run()
}

function BubbleBar({ editor, c, onError }: { editor: Editor; c: EditorCopy; onError: (error: string) => void }) {
  const s = useFormatting(editor)
  return <BubbleMenu editor={editor} appendTo={() => document.body} options={{ strategy: 'fixed', placement: 'top', offset: 10, shift: { padding: 12 }, flip: { padding: 12 } }} shouldShow={({ state }) => !state.selection.empty && !(state.selection instanceof NodeSelection)} className="note-bubble">
    <div className="flex items-center gap-0.5 border-b border-[rgb(var(--overlay)/0.1)] pb-1.5">
      <BBtn active={s.bold} onClick={() => editor.chain().focus().toggleBold().run()} label={c.bold}><Bold size={15} /></BBtn>
      <BBtn active={s.italic} onClick={() => editor.chain().focus().toggleItalic().run()} label={c.italic}><Italic size={15} /></BBtn>
      <BBtn active={s.strike} onClick={() => editor.chain().focus().toggleStrike().run()} label={c.strike}><Strikethrough size={15} /></BBtn>
      <BBtn active={s.link} onClick={() => editLink(editor, c, onError)} label={c.link}><Link2 size={15} /></BBtn>
      <BBtn active={s.quote} onClick={() => editor.chain().focus().toggleBlockquote().run()} label={c.quote}><Quote size={15} /></BBtn>
    </div>
    <div className="grid gap-1.5 pt-1.5"><Palette editor={editor} kind="highlight" value={s.highlight} c={c} /><Palette editor={editor} kind="color" value={s.color} c={c} /></div>
  </BubbleMenu>
}

const PALETTE = ['blue', 'green', 'amber', 'rose', 'purple'] as const
function Palette({ editor, kind, value, c }: { editor: Editor; kind: 'color' | 'highlight'; value?: string; c: EditorCopy }) {
  const isHighlight = kind === 'highlight'
  return <div className="note-palette flex min-w-0 items-center gap-1" role="group" aria-label={isHighlight ? c.highlight : c.textColor}>
    <span className="mr-1 flex w-[92px] shrink-0 items-center gap-1.5 text-[12px] text-ink-200">{isHighlight ? <Highlighter size={13} /> : <Type size={13} />}{isHighlight ? c.highlight : c.textColor}</span>
    {PALETTE.map((name) => {
      const color = `var(--note-${isHighlight ? 'highlight' : 'text'}-${name})`
      return <button key={name} type="button" aria-label={`${isHighlight ? c.highlight : c.textColor}: ${c[name]}`} aria-pressed={value === color} title={c[name]} onMouseDown={(event) => event.preventDefault()} onClick={() => { if (isHighlight) editor.chain().focus().setHighlight({ color }).run(); else editor.chain().focus().setColor(color).run() }} className="note-color-swatch" style={{ backgroundColor: color }}>{value === color && <Check size={12} strokeWidth={3} />}</button>
    })}
    <button type="button" aria-label={isHighlight ? c.resetHighlight : c.resetColor} title={isHighlight ? c.resetHighlight : c.resetColor} onMouseDown={(event) => event.preventDefault()} onClick={() => { if (isHighlight) editor.chain().focus().unsetHighlight().run(); else editor.chain().focus().unsetColor().run() }} className="note-color-reset"><X size={12} /></button>
  </div>
}


function BBtn({
  active = false,
  disabled = false,
  onClick,
  label,
  children,
}: {
  active?: boolean
  disabled?: boolean
  onClick: () => void
  label: string
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      title={label}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={[
        'flex h-8 w-8 shrink-0 items-center justify-center rounded-md transition-colors disabled:cursor-not-allowed disabled:opacity-25',
        active ? 'bg-ink-50 text-ink-950' : 'text-ink-100 hover:bg-[rgb(var(--overlay)/0.06)] hover:text-ink-50',
      ].join(' ')}
    >
      {children}
    </button>
  )
}
