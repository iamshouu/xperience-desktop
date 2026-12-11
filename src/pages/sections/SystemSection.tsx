import { isReadonlyDemo } from '../../lib/demoSession'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'motion/react'
import { FileText, Image as ImageIcon, Plus, Trash2 } from 'lucide-react'
import ConfirmDialog from '../../components/ConfirmDialog'
import StorageImage from '../../components/StorageImage'
import EmptyInscription from '../../components/EmptyInscription'
import { TerminalBackdrop } from '../../components/backtests/terminal'
import { useSystemCards } from '../../hooks/useSystemCards'
import { useT } from '../../hooks/useT'
import { localeOf, type Lang } from '../../lib/i18n'
import { deleteCardImages } from "../../desktop/media"
import { cardPreview, newCard, type SystemCard } from '../../lib/systemCards'
import { AddTile, CardShell } from '../../components/ui/card-shell'
import { GridLoading } from '../../components/ui/grid-skeleton'
import { getGridHint, setGridHint } from '../../lib/gridHints'

/* What the card shows about the page without opening it: its outline (first
 * headings), how long it reads, how many images it carries. */
interface PageMeta {
  headings: string[]
  words: number
  images: number
  excerpt: string
}

function metaOf(card: SystemCard): PageMeta {
  const excerpt = cardPreview(card)
  if (card.content && typeof DOMParser !== 'undefined') {
    try {
      const doc = new DOMParser().parseFromString(card.content, 'text/html')
      const headings = Array.from(doc.querySelectorAll('h1, h2, h3'))
        .map((h) => h.textContent?.trim() ?? '')
        .filter(Boolean)
        .slice(0, 3)
      const words = (doc.body.textContent ?? '').split(/\s+/).filter(Boolean).length
      const images = doc.querySelectorAll('img').length
      return { headings, words, images, excerpt }
    } catch {
      /* malformed html — fall through to the plain-text path */
    }
  }
  /* Legacy block model. */
  const headings = (card.blocks ?? [])
    .filter((b) => b.type === 'heading' && b.text?.trim())
    .map((b) => b.text!.trim())
    .slice(0, 3)
  const images = (card.blocks ?? []).filter((b) => b.type === 'image').length
  return { headings, words: excerpt.split(/\s+/).filter(Boolean).length, images, excerpt }
}

export default function SystemSection() {
  const { cards, loaded, create, remove } = useSystemCards()
  const { t } = useT()
  const navigate = useNavigate()
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [hint] = useState(() => getGridHint('systemCards'))
  useEffect(() => {
    if (loaded) setGridHint('systemCards', cards.length)
  }, [loaded, cards.length])

  const metaById = useMemo(() => {
    const m = new Map<string, PageMeta>()
    for (const c of cards) m.set(c.id, metaOf(c))
    return m
  }, [cards])

  const createCard = () => {
    const card = newCard(cards.length, '')
    void create(card).catch(() => {})
  }

  const openCard = (id: string) => navigate(`/app/system/${id}`)

  const confirmDelete = () => {
    const card = cards.find((c) => c.id === confirmId)
    if (card) {
      void deleteCardImages(card.content, card.cover)
      remove(card.id)
    }
    setConfirmId(null)
  }

  return (
    <TerminalBackdrop>
      <div className="pb-12 pt-16">
        <motion.header
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="mb-8 flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between"
        >
          <div className="max-w-2xl">
            <h1 className="text-[32px] font-semibold leading-[0.96] tracking-[-0.04em] text-ink-50 sm:text-[38px] lg:text-[42px]">
              {t('sys.title')}
            </h1>
          </div>
          <button
            type="button"
            onClick={createCard}
            className="inline-flex items-center gap-1.5 rounded-lg bg-ink-50 px-3.5 py-2 text-[12.5px] font-medium text-ink-950 transition-colors hover:bg-white active:scale-[0.98] [[data-theme=light]_&]:hover:bg-ink-50" disabled={isReadonlyDemo()}
          >
            <Plus size={15} /> {t('sys.newCard')}
          </button>
        </motion.header>

        {cards.length > 0 ? (
          <div className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {cards.map((card, i) => (
              <CardTile
                key={card.id}
                card={card}
                index={i}
                meta={metaById.get(card.id)}
                onOpen={() => openCard(card.id)}
                onDelete={() => setConfirmId(card.id)}
              />
            ))}
            <AddTile label={t('sys.addCard')} onClick={isReadonlyDemo() ? () => {} : (createCard)} minH={188} />
          </div>
        ) : loaded ? (
          <EmptyInscription title={t('sys.emptyTitle')} desc={t('sys.emptyBody')} mono />
        ) : (
          <GridLoading count={hint} label={t('sys.loading')} />
        )}

        <ConfirmDialog
          open={confirmId !== null}
          tone="danger"
          title={t('sys.deleteTitle')}
          message={t('sys.deleteMessage')}
          confirmLabel={t('common.delete')}
          onConfirm={confirmDelete}
          onCancel={() => setConfirmId(null)}
        />
      </div>
    </TerminalBackdrop>
  )
}

function CardTile({
  card,
  index,
  meta,
  onOpen,
  onDelete,
}: {
  card: SystemCard
  index: number
  meta: PageMeta | undefined
  onOpen: () => void
  onDelete: () => void
}) {
  const { t, lang } = useT()
  const name = card.title.trim() || t('sys.untitled')
  const m = meta ?? { headings: [], words: 0, images: 0, excerpt: '' }
  const empty = m.words === 0 && m.images === 0
  const readMin = Math.max(1, Math.round(m.words / 180))

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: Math.min(index * 0.04, 0.3), ease: [0.22, 1, 0.36, 1] }}
      className="group/wrap relative"
    >
      <CardShell onClick={onOpen} minH={188} flush>
        {card.cover && (
          <div className="h-[84px] w-full overflow-hidden border-b border-[rgb(var(--overlay)/0.06)]">
            <StorageImage
              src={card.cover}
              alt=""
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover transition-transform duration-500 group-hover/tile:scale-[1.03]"
            />
          </div>
        )}

        <div className="flex flex-1 flex-col p-5">
          <h3 className="truncate text-[15px] font-medium tracking-tight text-ink-50">{name}</h3>

          {m.headings.length > 0 ? (
            /* The document's own outline — you know what's inside before opening. */
            <ol className="mt-2.5 space-y-1 border-l border-[rgb(var(--overlay)/0.18)] pl-3">
              {m.headings.map((h, j) => (
                <li key={j} className="truncate text-[12.5px] leading-relaxed text-ink-100">
                  {h}
                </li>
              ))}
            </ol>
          ) : m.excerpt ? (
            <p className="mt-2 line-clamp-3 text-[12.5px] leading-relaxed text-ink-100">{m.excerpt}</p>
          ) : (
            <p className="mt-2 text-[12.5px] leading-relaxed text-ink-100">{t('sys.card.empty')}</p>
          )}

          <div className="mt-auto flex items-center gap-3 border-t border-[rgb(var(--overlay)/0.06)] pt-2.5 font-mono text-[11px] text-ink-100">
            {!empty && (
              <span className="inline-flex items-center gap-1">
                <FileText size={10.5} strokeWidth={1.75} />
                {t('sys.card.read', { n: readMin })}
              </span>
            )}
            {m.images > 0 && (
              <span className="inline-flex items-center gap-1">
                <ImageIcon size={10.5} strokeWidth={1.75} />
                {m.images}
              </span>
            )}
            <span className="ml-auto">{fmtTileDate(card.createdAt, lang)}</span>
          </div>
        </div>
      </CardShell>

      <button
        type="button"
        onClick={onDelete}
        className="absolute right-2.5 top-2.5 z-10 rounded-md bg-[rgb(var(--overlay)/0.06)] p-1.5 text-ink-100 opacity-0 backdrop-blur-sm transition-all hover:bg-down/15 hover:text-down focus-visible:opacity-100 group-hover/wrap:opacity-100"
        aria-label={t('sys.deleteCard')} disabled={isReadonlyDemo()}
      >
        <Trash2 size={13} />
      </button>
    </motion.div>
  )
}

function fmtTileDate(ms: number, lang: Lang): string {
  try {
    return new Date(ms).toLocaleDateString(localeOf(lang), { day: 'numeric', month: 'short' })
  } catch {
    return ''
  }
}
