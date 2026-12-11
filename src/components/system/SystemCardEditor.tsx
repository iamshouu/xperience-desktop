import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowLeft, Bold, Code, Heading1, Heading2, Heading3, Italic, Link2,
  List, ListOrdered, Loader2, Pencil, Strikethrough, Trash2, X,
} from 'lucide-react'
import { useEditor, useEditorState, EditorContent, type Editor } from '@tiptap/react'
import { isReadonlyDemo } from '../../lib/demoSession'
import { BubbleMenu } from '@tiptap/react/menus'
import StarterKit from '@tiptap/starter-kit'
import Placeholder from '@tiptap/extension-placeholder'
import { NodeSelection, TextSelection } from '@tiptap/pm/state'
import { ResizableImage } from './ImageBlock'
import StorageImage from '../StorageImage'
import TaskList from '@tiptap/extension-task-list'
import TaskItem from '@tiptap/extension-task-item'
import Link from '@tiptap/extension-link'
import { TextStyle } from '@tiptap/extension-text-style'
import Color from '@tiptap/extension-color'
import Highlight from '@tiptap/extension-highlight'
import { SlashCommand, buildSlashCommands } from './SlashCommand'
import { TrailingNode } from './trailingNode'
import BlockMenu from './BlockMenu'
import { ACCENTS, type SystemCard } from '../../lib/systemCards'
import { deleteStored, uploadImage } from "../../desktop/media"
import { useT } from '../../hooks/useT'
import { useTheme } from '../../hooks/useTheme'

interface Props {
  card: SystemCard
  onChange: (patch: Partial<SystemCard>) => void | Promise<void>
  onBack: () => void
  onDeleteRequest: () => void
}

function SystemCardEditor({ card, onChange, onBack, onDeleteRequest }: Props) {
  const { t } = useT()
  const [title, setTitle] = useState(card.title)
  const [cover, setCover] = useState<string | null>(card.cover)
  const [coverPath, setCoverPath] = useState<string | null>(card.coverPath)
  const [accent, setAccent] = useState<string | null>(card.accent)
  const [coverBusy, setCoverBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [handle, setHandle] = useState<{ top: number; left: number; pos: number } | null>(null)
  const [blockMenu, setBlockMenu] = useState<{ pos: number; x: number; y: number } | null>(null)

  const editorRef = useRef<Editor | null>(null)
  const lastHtmlRef = useRef<string>(card.content || '')
  const stateRef = useRef({ title, cover, coverPath, accent })
  stateRef.current = { title, cover, coverPath, accent }
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const buildPayload = useCallback((): Partial<SystemCard> => ({
    title: stateRef.current.title,
    cover: stateRef.current.cover,
    coverPath: stateRef.current.coverPath,
    accent: stateRef.current.accent,
    content:
      editorRef.current && !editorRef.current.isDestroyed
        ? editorRef.current.getHTML()
        : lastHtmlRef.current,
  }), [])

  const saveNow = useCallback(() => {
    Promise.resolve(onChangeRef.current(buildPayload())).catch(() => setError(t('sce.errSave')))
  }, [buildPayload, t])

  const scheduleSave = useCallback(() => {
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(saveNow, 500)
  }, [saveNow])

  const insertImageFile = useCallback(async (file: File) => {
    setError(null)
    try {
      const { url } = await uploadImage(file, card.id)
      editorRef.current?.chain().focus().setImage({ src: url }).run()
    } catch (e) {
      const msg = e instanceof Error && e.message === 'image-too-large'
        ? t('sce.errImageTooLarge')
        : t('sce.errImageAdd')
      setError(msg)
    }
  }, [card.id, t])

  const editor = useEditor({
    editable: !isReadonlyDemo(),
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] } }),
      Placeholder.configure({ placeholder: t('sce.tiptapPlaceholder') }),
      ResizableImage.configure({ inline: false, allowBase64: true }),
      TrailingNode,
      TaskList,
      TaskItem.configure({ nested: true }),
      Link.configure({
        openOnClick: false,
        autolink: true,
        HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' },
        isAllowedUri: (url) => /^(https?:\/\/|mailto:)/i.test(url.trim()),
      }),
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      SlashCommand.configure({ commands: buildSlashCommands(t, () => fileInputRef.current?.click()) }),
    ],
    content: card.content || '',
    editorProps: {
      attributes: { class: 'tiptap min-h-[55vh]' },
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
    onUpdate: ({ editor }) => {
      lastHtmlRef.current = editor.getHTML()
      scheduleSave()
    },
  }, [card.id])

  editorRef.current = editor

  useEffect(() => {
    if (!editor) return
    const onClick = (e: MouseEvent) => {
      const t = e.target as HTMLElement | null
      if (t?.closest('.tiptap-image-box')) return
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
  }, [cancelHide])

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

  const mounted = useRef(false)
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true
      return
    }
    scheduleSave()
  }, [title, cover, coverPath, accent, scheduleSave])

  useEffect(() => {
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current)
      void Promise.resolve(onChangeRef.current(buildPayload())).catch(() => {})
    }
  }, [buildPayload])

  const back = () => {
    if (saveTimer.current) clearTimeout(saveTimer.current)
    void Promise.resolve(onChangeRef.current(buildPayload())).catch(() => {})
    onBack()
  }

  const handleCoverPick = async (file: File | undefined) => {
    if (!file) return
    setError(null)
    setCoverBusy(true)
    try {
      const { url, path } = await uploadImage(file, card.id)
      const oldPath = coverPath
      setCover(url)
      setCoverPath(path)
      if (oldPath) void deleteStored(oldPath)
    } catch (e) {
      const msg = e instanceof Error && e.message === 'image-too-large'
        ? t('sce.errCoverTooLarge')
        : t('sce.errCoverAdd')
      setError(msg)
    } finally {
      setCoverBusy(false)
    }
  }

  return (
    <div className="pb-16">
      <CoverArea
        cover={cover}
        accent={accent}
        busy={coverBusy}
        onBack={back}
        onDelete={onDeleteRequest}
        onPick={handleCoverPick}
        onRemove={() => {
          if (coverPath) void deleteStored(coverPath)
          setCover(null)
          setCoverPath(null)
        }}
        onAccent={setAccent}
      />

      <div className="mx-auto mt-8 max-w-[1200px] px-1 sm:px-4">
        <input
          value={title}
          readOnly={isReadonlyDemo()}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={t('sce.titlePlaceholder')}
          className="w-full bg-transparent text-[30px] font-semibold tracking-tight text-ink-50 placeholder:text-ink-500 focus:outline-none sm:text-[34px]" disabled={isReadonlyDemo()}
        />

        <p className="mt-2 text-[11.5px] leading-relaxed text-ink-100">
          {t('sce.tiptapHint')}
        </p>

        <div
          className="relative mt-5"
          onMouseDown={(e) => {
            if (!editor) return
            const t = e.target as HTMLElement
            if (t.classList.contains('tiptap') || t === e.currentTarget) {
              e.preventDefault()
              editor.chain().focus().setTextSelection(editor.state.doc.content.size).run()
            }
          }}
        >
          {editor && !isReadonlyDemo() && <BubbleBar editor={editor} />}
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
              onClick={() => setBlockMenu({ pos: handle.pos, x: handle.left + 26, y: handle.top })} disabled={isReadonlyDemo()}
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
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) void insertImageFile(f)
          if (fileInputRef.current) fileInputRef.current.value = ''
        }} disabled={isReadonlyDemo()}
      />

      <AnimatePresence>
        {error && (
          <motion.div
            key="err"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="fixed bottom-5 left-1/2 z-[90] -translate-x-1/2 rounded-lg border border-down/30 bg-ink-900 px-4 py-2.5 text-[12px] text-down shadow-xl"
            onClick={() => setError(null)}
          >
            {error}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export default memo(SystemCardEditor, (a, b) => a.card.id === b.card.id)


function BubbleBar({ editor }: { editor: Editor }) {
  const s = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor.isActive('bold'),
      italic: editor.isActive('italic'),
      strike: editor.isActive('strike'),
      code: editor.isActive('code'),
      h1: editor.isActive('heading', { level: 1 }),
      h2: editor.isActive('heading', { level: 2 }),
      h3: editor.isActive('heading', { level: 3 }),
      bullet: editor.isActive('bulletList'),
      ordered: editor.isActive('orderedList'),
      link: editor.isActive('link'),
    }),
  })

  const setLink = () => {
    const prev = editor.getAttributes('link').href as string | undefined
    const url = window.prompt('URL', prev ?? '')
    if (url === null) return
    if (url === '') editor.chain().focus().unsetLink().run()
    else editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run()
  }

  return (
    <BubbleMenu
      editor={editor}
      shouldShow={({ state }) => {
        const sel = state.selection as { empty: boolean; node?: unknown }
        return !sel.empty && !sel.node
      }}
      className="flex items-center gap-0.5 rounded-lg border border-[rgb(var(--overlay)/0.1)] bg-ink-900/97 p-1 shadow-[0_18px_44px_-18px_rgba(0,0,0,0.7)] backdrop-blur-xl"
    >
      <BBtn active={!!s?.bold} onClick={() => editor.chain().focus().toggleBold().run()} label="Bold"><Bold size={14} /></BBtn>
      <BBtn active={!!s?.italic} onClick={() => editor.chain().focus().toggleItalic().run()} label="Italic"><Italic size={14} /></BBtn>
      <BBtn active={!!s?.strike} onClick={() => editor.chain().focus().toggleStrike().run()} label="Strikethrough"><Strikethrough size={14} /></BBtn>
      <BBtn active={!!s?.code} onClick={() => editor.chain().focus().toggleCode().run()} label="Code"><Code size={14} /></BBtn>
      <span className="mx-0.5 h-5 w-px bg-[rgb(var(--overlay)/0.1)]" />
      <BBtn active={!!s?.h1} onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()} label="Heading 1"><Heading1 size={14} /></BBtn>
      <BBtn active={!!s?.h2} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} label="Heading 2"><Heading2 size={14} /></BBtn>
      <BBtn active={!!s?.h3} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()} label="Heading 3"><Heading3 size={14} /></BBtn>
      <span className="mx-0.5 h-5 w-px bg-[rgb(var(--overlay)/0.1)]" />
      <BBtn active={!!s?.bullet} onClick={() => editor.chain().focus().toggleBulletList().run()} label="Bulleted list"><List size={14} /></BBtn>
      <BBtn active={!!s?.ordered} onClick={() => editor.chain().focus().toggleOrderedList().run()} label="Numbered list"><ListOrdered size={14} /></BBtn>
      <BBtn active={!!s?.link} onClick={setLink} label="Link"><Link2 size={14} /></BBtn>
    </BubbleMenu>
  )
}

function BBtn({
  active,
  onClick,
  label,
  children,
}: {
  active: boolean
  onClick: () => void
  label: string
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={[
        'flex h-7 w-7 items-center justify-center rounded-md transition-colors',
        active ? 'bg-ink-50 text-ink-950' : 'text-ink-100 hover:bg-[rgb(var(--overlay)/0.06)] hover:text-ink-50',
      ].join(' ')} disabled={isReadonlyDemo()}
    >
      {children}
    </button>
  )
}


function CoverArea({
  cover,
  accent,
  busy,
  onBack,
  onDelete,
  onPick,
  onRemove,
  onAccent,
}: {
  cover: string | null
  accent: string | null
  busy: boolean
  onBack: () => void
  onDelete: () => void
  onPick: (file: File | undefined) => void
  onRemove: () => void
  onAccent: (c: string) => void
}) {
  const { t } = useT()
  const { theme } = useTheme()
  const light = theme === 'light'
  const a = accent ?? ACCENTS[0]
  const pill =
    'rounded-lg bg-black/55 text-ink-100 backdrop-blur-md transition-colors hover:bg-black/75 ' +
    '[[data-theme=light]_&]:bg-white/80 [[data-theme=light]_&]:ring-1 [[data-theme=light]_&]:ring-black/[0.06] [[data-theme=light]_&]:hover:bg-white'
  return (
    <div className="group relative -mt-3 ml-[calc(50%-50vw)] h-72 w-screen overflow-hidden sm:h-96">
      {cover ? (
        <StorageImage src={cover} alt="" className="h-full w-full object-cover" />
      ) : (
        <div
          className="h-full w-full"
          style={{
            background: light
              ? `radial-gradient(120% 140% at 0% 0%, ${a}22, transparent 55%), radial-gradient(120% 140% at 100% 100%, ${a}1f, #eef1f6 72%)`
              : `radial-gradient(120% 140% at 0% 0%, ${a}40, transparent 60%), radial-gradient(120% 140% at 100% 100%, ${a}26, #0d1117 70%)`,
          }}
        />
      )}

      <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-ink-900/85 via-ink-900/30 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-ink-900 via-ink-900/40 to-transparent" />

      <div className="absolute inset-x-0 top-[68px] z-10 flex items-center justify-between px-6 sm:px-8 lg:px-12">
        <button
          type="button"
          onClick={onBack}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[12.5px] ${pill}`}
        >
          <ArrowLeft size={14} /> {t('sce.back')}
        </button>
        <div className="flex items-center gap-2">
          <span className="hidden text-[10px] uppercase tracking-[0.18em] text-ink-100 sm:inline">
            {t('sce.autosaved')}
          </span>
          <button
            type="button"
            onClick={onDelete}
            className="inline-flex items-center gap-1.5 rounded-lg bg-black/55 px-2.5 py-1.5 text-[12px] text-ink-100 backdrop-blur-md transition-colors hover:bg-down/40 hover:text-down [[data-theme=light]_&]:bg-white/80 [[data-theme=light]_&]:ring-1 [[data-theme=light]_&]:ring-black/[0.06]" disabled={isReadonlyDemo()}
          >
            <Trash2 size={13} /> {t('common.delete')}
          </button>
        </div>
      </div>

      <div className="absolute bottom-4 right-6 z-10 flex items-center gap-1.5 sm:right-8 lg:right-12">
        {!cover && (
          <div className="flex items-center gap-1 rounded-lg bg-black/45 px-2 py-1 opacity-0 backdrop-blur-md transition-opacity group-hover:opacity-100 [[data-theme=light]_&]:bg-white/80 [[data-theme=light]_&]:ring-1 [[data-theme=light]_&]:ring-black/[0.06]">
            {ACCENTS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => onAccent(c)}
                className={[
                  'h-4 w-4 rounded-full border transition-transform',
                  a === c ? 'scale-110 border-white/70 [[data-theme=light]_&]:border-black/40' : 'border-white/20 hover:scale-105 [[data-theme=light]_&]:border-black/20',
                ].join(' ')}
                style={{ background: c }}
                aria-label={t('sce.accentAria', { c })} disabled={isReadonlyDemo()}
              />
            ))}
          </div>
        )}
        <label className={`inline-flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-[12px] ${pill}`}>
          {busy ? <Loader2 size={12} className="animate-spin" /> : <Pencil size={12} />}
          {cover ? t('sce.replaceCover') : t('sce.addCover')}
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => onPick(e.target.files?.[0])} disabled={isReadonlyDemo()}
          />
        </label>
        {cover && (
          <button
            type="button"
            onClick={onRemove}
            className="rounded-lg bg-black/55 p-2 text-ink-100 opacity-0 backdrop-blur-md transition-opacity hover:bg-black/75 group-hover:opacity-100 [[data-theme=light]_&]:bg-white/80 [[data-theme=light]_&]:ring-1 [[data-theme=light]_&]:ring-black/[0.06] [[data-theme=light]_&]:hover:bg-white"
            aria-label={t('sce.removeCover')} disabled={isReadonlyDemo()}
          >
            <X size={13} />
          </button>
        )}
      </div>
    </div>
  )
}
