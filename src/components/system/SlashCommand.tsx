import { forwardRef, useEffect, useImperativeHandle, useState } from 'react'
import { Heading1, Heading2, Heading3, Image, List, ListChecks, ListOrdered, Minus, Quote, Type, type LucideIcon } from 'lucide-react'
import { Extension } from '@tiptap/core'
import type { Editor, Range } from '@tiptap/core'
import { ReactRenderer } from '@tiptap/react'
import Suggestion, { type SuggestionOptions } from '@tiptap/suggestion'

export interface SlashItem {
  title: string
  subtitle?: string
  icon: LucideIcon
  aliases?: string[]
  run: (editor: Editor, range: Range) => void
}

interface SlashOptions {
  commands: SlashItem[]
}


interface ListProps {
  items: SlashItem[]
  command: (item: SlashItem) => void
}
export interface ListHandle {
  onKeyDown: (props: { event: KeyboardEvent }) => boolean
}

const SlashList = forwardRef<ListHandle, ListProps>(({ items, command }, ref) => {
  const [selected, setSelected] = useState(0)
  useEffect(() => setSelected(0), [items])

  useImperativeHandle(ref, () => ({
    onKeyDown: ({ event }) => {
      if (items.length === 0) return false
      if (event.key === 'ArrowDown') {
        setSelected((s) => (s + 1) % items.length)
        return true
      }
      if (event.key === 'ArrowUp') {
        setSelected((s) => (s - 1 + items.length) % items.length)
        return true
      }
      if (event.key === 'Enter') {
        const it = items[selected]
        if (it) command(it)
        return true
      }
      return false
    },
  }))

  if (items.length === 0) return null

  return (
    <div className="w-[260px] overflow-hidden rounded-xl border border-[rgb(var(--overlay)/0.1)] bg-ink-900/97 py-1 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.8)] backdrop-blur-xl">
      <div className="max-h-[300px] overflow-y-auto">
        {items.map((it, i) => {
          const active = i === selected
          return (
            <button
              key={it.title}
              type="button"
              data-slash-item
              onMouseEnter={() => setSelected(i)}
              onMouseDown={(e) => { e.preventDefault(); command(it) }}
              className={[
                'flex w-full items-center gap-2.5 px-3 py-1.5 text-left transition-colors',
                active ? 'bg-accent-soft' : 'hover:bg-[rgb(var(--overlay)/0.05)]',
              ].join(' ')}
            >
              <span
                className={[
                  'flex h-7 w-7 shrink-0 items-center justify-center rounded-md border transition-colors',
                  active
                    ? 'border-accent/40 bg-ink-900 text-accent'
                    : 'border-[rgb(var(--overlay)/0.08)] bg-[rgb(var(--overlay)/0.02)] text-ink-100',
                ].join(' ')}
              >
                <it.icon size={16} />
              </span>
              <div className="flex min-w-0 flex-col leading-tight">
                <span className={['truncate text-[13px] font-medium', active ? 'text-accent' : 'text-ink-100'].join(' ')}>
                  {it.title}
                </span>
                {it.subtitle && <span className="truncate text-[10.5px] text-ink-100">{it.subtitle}</span>}
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
})
SlashList.displayName = 'SlashList'


function makeSuggestion(commands: SlashItem[]): Omit<SuggestionOptions<SlashItem>, 'editor'> {
  return {
    char: '/',
    startOfLine: false,
    items: ({ query }) => {
      const q = query.toLowerCase().trim()
      if (!q) return commands
      return commands.filter(
        (c) => c.title.toLowerCase().includes(q) || (c.aliases ?? []).some((a) => a.includes(q)),
      )
    },
    command: ({ editor, range, props }) => props.run(editor, range),
    render: () => {
      let component: ReactRenderer<ListHandle, ListProps> | null = null
      let el: HTMLElement | null = null

      const place = (rect: DOMRect | null) => {
        if (!el || !rect) return
        const below = window.innerHeight - rect.bottom
        el.style.left = `${Math.min(rect.left, window.innerWidth - 280)}px`
        if (below < 320) {
          el.style.top = ''
          el.style.bottom = `${window.innerHeight - rect.top + 6}px`
        } else {
          el.style.bottom = ''
          el.style.top = `${rect.bottom + 6}px`
        }
      }

      return {
        onStart: (props) => {
          component = new ReactRenderer(SlashList, {
            props: { items: props.items, command: (item: SlashItem) => props.command(item) },
            editor: props.editor,
          })
          el = component.element
          el.style.position = 'fixed'
          el.style.zIndex = '130'
          document.body.appendChild(el)
          place(props.clientRect?.() ?? null)
          props.editor.on('destroy', () => {
            el?.remove()
            component?.destroy()
            el = null
            component = null
          })
        },
        onUpdate: (props) => {
          component?.updateProps({ items: props.items, command: (item: SlashItem) => props.command(item) })
          place(props.clientRect?.() ?? null)
        },
        onKeyDown: (props) => {
          if (props.event.key === 'Escape') return false
          return component?.ref?.onKeyDown(props) ?? false
        },
        onExit: () => {
          el?.remove()
          component?.destroy()
          el = null
          component = null
        },
      }
    },
  }
}

export const SlashCommand = Extension.create<SlashOptions>({
  name: 'slashCommand',
  addOptions() {
    return { commands: [] }
  },
  addProseMirrorPlugins() {
    return [
      Suggestion<SlashItem>({
        editor: this.editor,
        ...makeSuggestion(this.options.commands),
      }),
    ]
  },
})


export function buildSlashCommands(
  t: (k: string) => string,
  onImage: () => void,
): SlashItem[] {
  const del = (editor: Editor, range: Range) => editor.chain().focus().deleteRange(range)
  return [
    { title: t('sce.cmd.text'), icon: Type, aliases: ['p', 'paragraph', 'текст'], run: (e, r) => del(e, r).setParagraph().run() },
    { title: t('sce.cmd.h1'), icon: Heading1, aliases: ['h1', 'title', 'заголовок'], run: (e, r) => del(e, r).toggleHeading({ level: 1 }).run() },
    { title: t('sce.cmd.h2'), icon: Heading2, aliases: ['h2'], run: (e, r) => del(e, r).toggleHeading({ level: 2 }).run() },
    { title: t('sce.cmd.h3'), icon: Heading3, aliases: ['h3'], run: (e, r) => del(e, r).toggleHeading({ level: 3 }).run() },
    { title: t('sce.cmd.bullet'), icon: List, aliases: ['ul', 'list', 'список'], run: (e, r) => del(e, r).toggleBulletList().run() },
    { title: t('sce.cmd.ordered'), icon: ListOrdered, aliases: ['ol', 'numbered', 'нумер'], run: (e, r) => del(e, r).toggleOrderedList().run() },
    { title: t('sce.cmd.todo'), icon: ListChecks, aliases: ['todo', 'task', 'чек'], run: (e, r) => del(e, r).toggleTaskList().run() },
    { title: t('sce.cmd.quote'), icon: Quote, aliases: ['quote', 'цитата'], run: (e, r) => del(e, r).toggleBlockquote().run() },
    { title: t('sce.cmd.divider'), icon: Minus, aliases: ['hr', 'divider', 'разделитель'], run: (e, r) => del(e, r).setHorizontalRule().run() },
    { title: t('sce.cmd.image'), icon: Image, aliases: ['img', 'photo', 'картинка'], run: (e, r) => { del(e, r).run(); onImage() } },
  ]
}
