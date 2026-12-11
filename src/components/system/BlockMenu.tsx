import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Editor } from '@tiptap/react'
import {
  Type, Heading1, Heading2, Heading3, List, ListOrdered, ListChecks,
  Quote, Code2, Copy, CopyPlus, Trash2, Palette, Repeat2, ChevronRight,
  ChevronUp, ChevronDown,
} from 'lucide-react'
import { useT } from '../../hooks/useT'

interface Props {
  editor: Editor
  pos: number
  anchor: { x: number; y: number }
  onClose: () => void
}

const TEXT_COLORS: { key: string; color: string | null }[] = [
  { key: 'default', color: null },
  { key: 'gray', color: '#9b9b9b' },
  { key: 'brown', color: '#b08968' },
  { key: 'orange', color: '#e3892b' },
  { key: 'yellow', color: '#e0b341' },
  { key: 'green', color: '#4f9d69' },
  { key: 'blue', color: '#4a9fd4' },
  { key: 'purple', color: '#a98bd6' },
  { key: 'pink', color: '#d472a8' },
  { key: 'red', color: '#e25c54' },
]

const BG_COLORS: { key: string; color: string | null }[] = [
  { key: 'default', color: null },
  { key: 'gray', color: 'rgba(120,120,120,0.25)' },
  { key: 'brown', color: 'rgba(150,110,80,0.25)' },
  { key: 'orange', color: 'rgba(217,115,13,0.24)' },
  { key: 'yellow', color: 'rgba(203,145,47,0.24)' },
  { key: 'green', color: 'rgba(68,131,97,0.30)' },
  { key: 'blue', color: 'rgba(51,126,169,0.30)' },
  { key: 'purple', color: 'rgba(144,101,176,0.30)' },
  { key: 'pink', color: 'rgba(193,76,138,0.28)' },
  { key: 'red', color: 'rgba(212,76,71,0.28)' },
]

export default function BlockMenu({ editor, pos, anchor, onClose }: Props) {
  const { t } = useT()
  const [sub, setSub] = useState<'turn' | 'color' | null>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    const onDown = (e: PointerEvent) => {
      if (!panelRef.current?.contains(e.target as Node)) onClose()
    }
    window.addEventListener('keydown', onKey)
    const id = window.setTimeout(() => document.addEventListener('pointerdown', onDown, true), 0)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.clearTimeout(id)
      document.removeEventListener('pointerdown', onDown, true)
    }
  }, [onClose])

  let node = null
  try {
    if (pos >= 0 && pos <= editor.state.doc.content.size) node = editor.state.doc.nodeAt(pos)
  } catch {
    node = null
  }
  if (!node) return null
  const inner = { from: pos + 1, to: pos + node.nodeSize - 1 }
  const isAtom = node.isAtom

  const safe = (fn: () => void) => {
    try { fn() } catch { /* command failed — still close the menu */ }
    onClose()
  }

  const turn = (fn: (c: ReturnType<Editor['chain']>) => ReturnType<Editor['chain']>) =>
    safe(() => fn(editor.chain().focus().setTextSelection(pos + 1)).run())
  const colorText = (c: string | null) =>
    safe(() => {
      const chain = editor.chain().focus().setTextSelection(inner)
      ;(c ? chain.setColor(c) : chain.unsetColor()).run()
    })
  const colorBg = (c: string | null) =>
    safe(() => {
      const chain = editor.chain().focus().setTextSelection(inner)
      ;(c ? chain.setHighlight({ color: c }) : chain.unsetHighlight()).run()
    })
  const duplicate = () =>
    safe(() => editor.chain().focus().insertContentAt(pos + node.nodeSize, node.toJSON()).run())
  const copy = () => safe(() => { void navigator.clipboard?.writeText(node.textContent ?? '') })
  const remove = () =>
    safe(() => editor.chain().focus().deleteRange({ from: pos, to: pos + node.nodeSize }).run())
  const move = (dir: -1 | 1) =>
    safe(() => {
      const { state, view } = editor
      if (dir === 1) {
        const next = state.doc.nodeAt(pos + node.nodeSize)
        if (!next) return
        view.dispatch(state.tr.delete(pos, pos + node.nodeSize).insert(pos + next.nodeSize, node).scrollIntoView())
      } else {
        const idx = state.doc.resolve(pos).index(0)
        if (idx <= 0) return
        const prev = state.doc.child(idx - 1)
        view.dispatch(state.tr.delete(pos, pos + node.nodeSize).insert(pos - prev.nodeSize, node).scrollIntoView())
      }
    })

  const TURN_ITEMS = [
    { label: t('sce.cmd.text'), Icon: Type, run: () => turn((c) => c.setParagraph()) },
    { label: t('sce.cmd.h1'), Icon: Heading1, run: () => turn((c) => c.setNode('heading', { level: 1 })) },
    { label: t('sce.cmd.h2'), Icon: Heading2, run: () => turn((c) => c.setNode('heading', { level: 2 })) },
    { label: t('sce.cmd.h3'), Icon: Heading3, run: () => turn((c) => c.setNode('heading', { level: 3 })) },
    { label: t('sce.cmd.bullet'), Icon: List, run: () => turn((c) => c.toggleBulletList()) },
    { label: t('sce.cmd.ordered'), Icon: ListOrdered, run: () => turn((c) => c.toggleOrderedList()) },
    { label: t('sce.cmd.todo'), Icon: ListChecks, run: () => turn((c) => c.toggleTaskList()) },
    { label: t('sce.cmd.quote'), Icon: Quote, run: () => turn((c) => c.toggleBlockquote()) },
    { label: t('sce.cmd.code'), Icon: Code2, run: () => turn((c) => c.toggleCodeBlock()) },
  ]

  const menu = (
    <div
      ref={panelRef}
      className="fixed z-[121] flex items-start gap-1.5"
      style={{ left: anchor.x, top: anchor.y }}
    >
        <div className="w-[224px] overflow-hidden rounded-xl border border-[rgb(var(--overlay)/0.1)] bg-ink-700/97 py-1 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.85)] backdrop-blur-xl">
          {!isAtom && (
            <>
              <Row Icon={Palette} label={t('sce.bm.color')} chevron onHover={() => setSub('color')} />
              <Row Icon={Repeat2} label={t('sce.bm.turnInto')} chevron onHover={() => setSub('turn')} />
              <Divider />
            </>
          )}
          <Row Icon={ChevronUp} label={t('sce.bm.moveUp')} onHover={() => setSub(null)} onClick={() => move(-1)} />
          <Row Icon={ChevronDown} label={t('sce.bm.moveDown')} onHover={() => setSub(null)} onClick={() => move(1)} />
          <Row Icon={CopyPlus} label={t('sce.bm.duplicate')} onHover={() => setSub(null)} onClick={duplicate} />
          {!isAtom && <Row Icon={Copy} label={t('sce.bm.copy')} onHover={() => setSub(null)} onClick={copy} />}
          <Divider />
          <Row Icon={Trash2} label={t('sce.bm.delete')} danger onHover={() => setSub(null)} onClick={remove} />
        </div>

        {sub === 'turn' && (
          <div className="w-[208px] overflow-hidden rounded-xl border border-[rgb(var(--overlay)/0.1)] bg-ink-700/97 py-1 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.85)] backdrop-blur-xl">
            <Label>{t('sce.bm.turnInto')}</Label>
            {TURN_ITEMS.map((it) => (
              <Row key={it.label} Icon={it.Icon} label={it.label} onClick={it.run} />
            ))}
          </div>
        )}
        {sub === 'color' && (
          <div className="max-h-[420px] w-[210px] overflow-y-auto rounded-xl border border-[rgb(var(--overlay)/0.1)] bg-ink-700/97 py-1 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.85)] backdrop-blur-xl">
            <Label>{t('sce.bm.textColor')}</Label>
            {TEXT_COLORS.map((c) => (
              <ColorRow
                key={`t-${c.key}`}
                swatch={<span className="flex h-4 w-4 items-center justify-center rounded text-[12px] font-semibold" style={{ color: c.color ?? 'var(--color-ink-100)' }}>A</span>}
                label={t(`sce.color.${c.key}`)}
                onClick={() => colorText(c.color)}
              />
            ))}
            <Label>{t('sce.bm.bgColor')}</Label>
            {BG_COLORS.map((c) => (
              <ColorRow
                key={`b-${c.key}`}
                swatch={<span className="h-4 w-4 rounded border border-[rgb(var(--overlay)/0.15)]" style={{ background: c.color ?? 'transparent' }} />}
                label={t(`sce.color.${c.key}`)}
                onClick={() => colorBg(c.color)}
              />
            ))}
          </div>
        )}
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(menu, document.body) : menu
}


function Row({
  Icon,
  label,
  chevron,
  danger,
  onClick,
  onHover,
}: {
  Icon: React.ComponentType<{ size?: number }>
  label: string
  chevron?: boolean
  danger?: boolean
  onClick?: () => void
  onHover?: () => void
}) {
  return (
    <button
      type="button"
      data-bm-item
      onMouseEnter={onHover}
      onClick={onClick}
      className={[
        'flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-[13px] transition-colors',
        danger ? 'text-down hover:bg-down/10' : 'text-ink-100 hover:bg-[rgb(var(--overlay)/0.06)]',
      ].join(' ')}
    >
      <span className={danger ? 'text-down' : 'text-ink-100'}><Icon size={15} /></span>
      <span className="flex-1">{label}</span>
      {chevron && <ChevronRight size={14} className="text-ink-100" />}
    </button>
  )
}

function ColorRow({ swatch, label, onClick }: { swatch: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-[13px] text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.06)]"
    >
      {swatch}
      <span className="flex-1">{label}</span>
    </button>
  )
}

function Divider() {
  return <div className="my-1 h-px bg-[rgb(var(--overlay)/0.07)]" />
}

function Label({ children }: { children: React.ReactNode }) {
  return <div className="px-3 pb-0.5 pt-1.5 text-[9.5px] font-medium uppercase tracking-[0.16em] text-ink-100">{children}</div>
}
