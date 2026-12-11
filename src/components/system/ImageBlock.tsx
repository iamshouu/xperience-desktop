import StorageImage, { type ImageLoadPhase } from '../StorageImage'
import { useT } from '../../hooks/useT'
import { useRef, useState } from 'react'
import Image from '@tiptap/extension-image'
import { ReactNodeViewRenderer, NodeViewWrapper, type NodeViewProps } from '@tiptap/react'
import { AlignCenter, AlignLeft, AlignRight, ChevronDown, ChevronUp, ImageOff, Loader2, RotateCcw } from 'lucide-react'

type Align = 'left' | 'center' | 'right'

function safeImageWidth(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const match = value.trim().match(/^(\d+(?:\.\d+)?)(px|%)$/)
  if (!match) return null
  const amount = Number(match[1])
  if (!Number.isFinite(amount)) return null
  return match[2] === '%'
    ? `${Math.max(10, Math.min(100, amount))}%`
    : `${Math.max(80, Math.min(2400, amount))}px`
}

function safeImageAlign(value: unknown): Align {
  return value === 'left' || value === 'right' ? value : 'center'
}

function ImageView({ node, updateAttributes, selected, getPos, editor }: NodeViewProps) {
  const { src, width, align } = node.attrs as { src: string; width: string | null; align: Align }
  const imgRef = useRef<HTMLImageElement>(null)
  const { lang } = useT()
  const [phase, setPhase] = useState<ImageLoadPhase>('loading')
  const [retry, setRetry] = useState(0)

  const move = (dir: -1 | 1) => {
    if (!editor.isEditable) return
    const pos = typeof getPos === 'function' ? getPos() : null
    if (pos == null) return
    const { state, view } = editor
    const self = state.doc.nodeAt(pos)
    if (!self) return
    let tr = state.tr
    if (dir === 1) {
      const next = state.doc.nodeAt(pos + self.nodeSize)
      if (!next) return
      tr = tr.delete(pos, pos + self.nodeSize).insert(pos + next.nodeSize, self)
    } else {
      const idx = state.doc.resolve(pos).index(0)
      if (idx <= 0) return
      const prev = state.doc.child(idx - 1)
      tr = tr.delete(pos, pos + self.nodeSize).insert(pos - prev.nodeSize, self)
    }
    view.dispatch(tr.scrollIntoView())
  }

  const startResize = (e: React.PointerEvent) => {
    if (!editor.isEditable) return
    e.preventDefault()
    e.stopPropagation()
    const img = imgRef.current
    if (!img) return
    const strip = e.currentTarget as HTMLElement
    try { strip.setPointerCapture(e.pointerId) } catch { /* pointer capture unsupported */ }
    const startX = e.clientX
    const startW = img.offsetWidth
    const maxW = (img.closest('.tiptap'))?.clientWidth ?? 900
    const onMove = (ev: PointerEvent) => {
      const next = Math.max(80, Math.min(startW + (ev.clientX - startX), maxW))
      img.style.width = `${Math.round(next)}px`
    }
    const onUp = (ev: PointerEvent) => {
      strip.removeEventListener('pointermove', onMove)
      strip.removeEventListener('pointerup', onUp)
      try { strip.releasePointerCapture(ev.pointerId) } catch { /* capture already released */ }
      updateAttributes({ width: img.style.width })
    }
    strip.addEventListener('pointermove', onMove)
    strip.addEventListener('pointerup', onUp)
  }

  const justify = align === 'left' ? 'flex-start' : align === 'right' ? 'flex-end' : 'center'
  const setAlign = (a: Align) => updateAttributes({ align: a })

  return (
    <NodeViewWrapper className="tiptap-image" data-align={align} style={{ display: 'flex', justifyContent: justify }}>
      <div className="tiptap-image-box">
        <StorageImage
          ref={imgRef}
          src={src}
          retryKey={retry}
          onStatusChange={setPhase}
          decoding="async"
          alt={String(node.attrs.alt ?? '')}
          draggable={false}
          style={{ width: width || 'auto', display: phase === 'error' ? 'none' : undefined }}
          className={selected ? 'is-selected' : ''}
        />
        {phase !== 'ready' && <div className="flex min-h-32 min-w-48 items-center justify-center gap-2 rounded-lg border border-ink-500/15 px-4 text-sm text-ink-200" contentEditable={false} role="status">
          {phase === 'error' ? <><ImageOff size={17} /><button type="button" className="flex items-center gap-2" onClick={() => { setPhase('loading'); setRetry(value => value + 1) }}><RotateCcw size={14} />{lang === 'ru' ? 'Загрузить снова' : lang === 'uk' ? 'Завантажити знову' : 'Try again'}</button></> : <Loader2 size={18} className="animate-spin" />}
        </div>}

        {editor.isEditable && <div className="tiptap-image-toolbar" contentEditable={false}>
          <button type="button" aria-label="Align left" onMouseDown={(e) => e.preventDefault()} onClick={() => setAlign('left')} className={align === 'left' ? 'is-active' : ''}>
            <AlignLeft size={14} />
          </button>
          <button type="button" aria-label="Align center" onMouseDown={(e) => e.preventDefault()} onClick={() => setAlign('center')} className={align === 'center' ? 'is-active' : ''}>
            <AlignCenter size={14} />
          </button>
          <button type="button" aria-label="Align right" onMouseDown={(e) => e.preventDefault()} onClick={() => setAlign('right')} className={align === 'right' ? 'is-active' : ''}>
            <AlignRight size={14} />
          </button>
          <span className="tiptap-image-toolbar-sep" />
          <button type="button" aria-label="Move up" onMouseDown={(e) => e.preventDefault()} onClick={() => move(-1)}>
            <ChevronUp size={14} />
          </button>
          <button type="button" aria-label="Move down" onMouseDown={(e) => e.preventDefault()} onClick={() => move(1)}>
            <ChevronDown size={14} />
          </button>
        </div>}

        {editor.isEditable && <div
          className="tiptap-image-resizer"
          contentEditable={false}
          onPointerDown={startResize}
          onDragStart={(e) => e.preventDefault()}
          aria-label="Resize image"
        />}
      </div>
    </NodeViewWrapper>
  )
}

export const ResizableImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      width: {
        default: null,
        parseHTML: (el) => safeImageWidth(el.style.width || el.getAttribute('width')),
        renderHTML: (attrs) => {
          const width = safeImageWidth(attrs.width)
          return width ? { style: `width: ${width}` } : {}
        },
      },
      align: {
        default: 'center',
        parseHTML: (el) => safeImageAlign(el.getAttribute('data-align')),
        renderHTML: (attrs) => ({ 'data-align': safeImageAlign(attrs.align) }),
      },
    }
  },
  addNodeView() {
    return ReactNodeViewRenderer(ImageView)
  },
})
