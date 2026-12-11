import { isReadonlyDemo } from '../../lib/demoSession'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'motion/react'
import { Plus, Trash2 } from 'lucide-react'
import ConfirmDialog from '../../components/ConfirmDialog'
import EmptyInscription from '../../components/EmptyInscription'
import { useT } from '../../hooks/useT'
import { localeOf, type Lang } from '../../lib/i18n'
import { useBacktestSets, useBacktestTrades } from '../../hooks/useBacktests'
import {
  effectiveR,
  newSet,
  deleteSetTrades,
  type BacktestSet,
  type ComputedBacktestTrade,
  type NewSetDraft,
} from '../../lib/backtests'
import { deleteCardImages } from "../../desktop/media"
import { BACKTEST_SURFACE_PATTERN, fmtPF, fmtR, toneOf } from '../../components/backtests/terminal'
import { GridLoading } from '../../components/ui/grid-skeleton'
import { getGridHint, setGridHint } from '../../lib/gridHints'
import BacktestSetCreateModal from '../../components/BacktestSetCreateModal'

/* Per-set digest for the registry: only the comparable headline evidence.
 * Detailed charts remain inside the set report, where they have proper context. */
interface SetDigest {
  count: number
  winRate: number | null
  profitFactor: number
  netR: number
}

const SAMPLE_TARGET = 30

function digestOf(trades: ComputedBacktestTrade[]): SetDigest {
  const closed = [...trades]
    .filter((t) => t.status === 'closed')
    .sort((a, b) => a.createdAt - b.createdAt)
  const rs = closed.map(effectiveR)
  const wins = closed.filter((t) => t.effectiveResult === 'win').length
  const losses = closed.filter((t) => t.effectiveResult === 'lose').length
  const grossWin = rs.filter((r) => r > 0).reduce((a, b) => a + b, 0)
  const grossLoss = Math.abs(rs.filter((r) => r < 0).reduce((a, b) => a + b, 0))
  const netR = rs.reduce((sum, r) => sum + r, 0)
  return {
    count: closed.length,
    winRate: wins + losses > 0 ? (wins / (wins + losses)) * 100 : null,
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? Infinity : 0,
    netR,
  }
}

export default function BacktestsSection() {
  const { t } = useT()
  const navigate = useNavigate()
  const { sets, loaded, create, remove } = useBacktestSets()
  const { trades } = useBacktestTrades()
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [hint] = useState(() => getGridHint('backtestSets'))
  useEffect(() => {
    if (loaded) setGridHint('backtestSets', sets.length)
  }, [loaded, sets.length])

  const digests = useMemo(() => {
    const bySet = new Map<string, ComputedBacktestTrade[]>()
    for (const tr of trades) {
      const list = bySet.get(tr.setId)
      if (list) list.push(tr)
      else bySet.set(tr.setId, [tr])
    }
    const m = new Map<string, SetDigest>()
    for (const s of sets) m.set(s.id, digestOf(bySet.get(s.id) ?? []))
    return m
  }, [sets, trades])
  const totalClosed = useMemo(
    () => [...digests.values()].reduce((sum, digest) => sum + digest.count, 0),
    [digests],
  )
  const readySets = useMemo(
    () => [...digests.values()].filter((digest) => digest.count >= SAMPLE_TARGET).length,
    [digests],
  )

  const createSet = () => setCreateOpen(true)
  const handleCreate = async (draft: NewSetDraft) => {
    const set = newSet(sets.length, draft)
    await create(set).catch(() => {})
    setCreateOpen(false)
  }

  const confirmDelete = () => {
    const id = confirmId
    if (id) {
      const s = sets.find((x) => x.id === id)
      if (s?.cover) void deleteCardImages(null, s.cover)
      void deleteSetTrades(id)
      remove(id)
    }
    setConfirmId(null)
  }

  return (
    <BacktestRegistrySurface>
      <div className="pb-16 pt-20">
        <motion.header
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="mb-5 grid gap-4 border-b border-ink-600 pb-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end"
        >
          <div className="max-w-2xl">
            <h1 className="text-[32px] font-semibold leading-[0.96] tracking-[-0.04em] text-ink-50 sm:text-[38px] lg:text-[42px]">
              {t('bt.title')}
            </h1>
          </div>
          <div className="flex flex-wrap items-stretch gap-3">
            <div className="grid min-w-[280px] grid-cols-3 divide-x divide-ink-600 overflow-hidden rounded-lg border border-ink-600 bg-ink-900">
              <RegistryStat label={t('bt.registry.sets')} value={String(sets.length)} />
              <RegistryStat label={t('bt.registry.closed')} value={String(totalClosed)} />
              <RegistryStat label={t('bt.registry.ready')} value={String(readySets)} />
            </div>
            <button
              type="button"
              onClick={createSet}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-ink-50 px-4 py-2 text-[12.5px] font-semibold text-ink-950 transition-colors hover:bg-white active:scale-[0.98] [[data-theme=light]_&]:hover:bg-ink-50" disabled={isReadonlyDemo()}
            >
              <Plus size={15} /> {t('bt.newSet')}
            </button>
          </div>
        </motion.header>

        {sets.length === 0 ? (
          loaded ? (
            <EmptyInscription title={t('bt.empty.title')} desc={t('bt.empty.body')} mono />
          ) : (
            <GridLoading count={hint} label={t('bt.loading')} />
          )
        ) : (
          <div className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {sets.map((set, i) => (
              <SetTile
                key={set.id}
                set={set}
                index={i}
                digest={digests.get(set.id)}
                onOpen={() => navigate(`/app/backtests/${set.id}`)}
                onDelete={() => setConfirmId(set.id)}
              />
            ))}
            <AddSetTile label={t('bt.addSet')} onClick={isReadonlyDemo() ? () => {} : (createSet)} />
          </div>
        )}

        <BacktestSetCreateModal
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          onCreate={handleCreate}
        />
        <ConfirmDialog
          open={confirmId !== null}
          tone="danger"
          title={t('bt.deleteTitle')}
          message={t('bt.deleteMessage')}
          confirmLabel={t('common.delete')}
          onConfirm={confirmDelete}
          onCancel={() => setConfirmId(null)}
        />
      </div>
    </BacktestRegistrySurface>
  )
}

function BacktestRegistrySurface({ children }: { children: ReactNode }) {
  return (
    <div className="relative -mx-6 -mb-24 -mt-3 min-h-screen overflow-hidden px-6 sm:-mx-8 sm:px-8 lg:-mx-12 lg:px-12 2xl:-mx-16 2xl:px-16">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-ink-950" />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={BACKTEST_SURFACE_PATTERN}
      />
      <div className="relative">{children}</div>
    </div>
  )
}

function SetTile({
  set,
  index,
  digest,
  onOpen,
  onDelete,
}: {
  set: BacktestSet
  index: number
  digest: SetDigest | undefined
  onOpen: () => void
  onDelete: () => void
}) {
  const { t, lang } = useT()
  const name = set.title.trim() || t('bt.untitled')
  const period = fmtRange(set.timingFrom, set.timingTo, lang)
  const d = digest ?? { count: 0, winRate: null, profitFactor: 0, netR: 0 }
  const hasTrades = d.count > 0
  const tone = toneOf(d.netR)
  const sampleProgress = Math.min((d.count / SAMPLE_TARGET) * 100, 100)
  const sampleState =
    d.count === 0
      ? t('bt.card.sampleEmpty')
      : d.count < SAMPLE_TARGET
        ? t('bt.card.sampleCollecting')
        : t('bt.card.sampleReady')

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: Math.min(index * 0.04, 0.3), ease: [0.22, 1, 0.36, 1] }}
      className="group/wrap relative"
    >
      <div
        role="button"
        tabIndex={0}
        aria-label={`${t('bt.openSet')}: ${name}`}
        onClick={onOpen}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            onOpen()
          }
        }}
        className="group/tile relative flex min-h-[352px] w-full cursor-pointer flex-col overflow-hidden rounded-xl border border-ink-600 bg-ink-800 text-left shadow-[0_18px_45px_-34px_rgba(0,0,0,0.9)] transition-[border-color,transform,box-shadow] duration-200 hover:-translate-y-px hover:border-ink-500 hover:shadow-[0_24px_54px_-34px_rgba(0,0,0,0.95)] focus:outline-none focus-visible:ring-2 focus-visible:ring-ink-300 [[data-theme=light]_&]:bg-ink-700"
      >
        <div className="px-4 pb-3 pt-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="min-w-0 truncate text-[18px] font-semibold tracking-[-0.018em] text-ink-50">{name}</h3>
            <span className="rounded-md border border-ink-500 bg-ink-900 px-2 py-1 text-[10px] font-semibold text-ink-100">
              {sampleState}
            </span>
          </div>

          <p className="mt-1.5 line-clamp-2 min-h-9 text-[12px] leading-[1.5] text-ink-100">
            {set.description.trim() || t('bt.card.noDescription')}
          </p>
        </div>

        <div className="flex min-h-10 flex-col items-start justify-center gap-1 border-y border-ink-600 px-4 py-2.5 xl:flex-row xl:items-center xl:justify-between xl:gap-3">
          <div className="shrink-0 text-[10px] font-semibold text-ink-100">{t('bt.card.period')}</div>
          <div className="min-w-0 whitespace-nowrap font-mono text-[11.5px] font-medium tabular-nums text-ink-50 xl:text-right">{period}</div>
        </div>

        <div className="grid grid-cols-2 overflow-hidden border-b border-ink-600 xl:grid-cols-4">
          {hasTrades ? (
            <>
              <CardMetric label={t('bt.card.net')} value={fmtR(d.netR)} color={tone} primary />
              <CardMetric label={t('bt.card.closed')} value={String(d.count)} />
              <CardMetric label={t('bt.card.winRate')} value={d.winRate != null ? `${Math.round(d.winRate)}%` : '—'} />
              <CardMetric label={t('bt.card.profitFactor')} value={fmtPF(d.profitFactor)} />
            </>
          ) : (
            <span className="col-span-2 px-4 py-5 text-[11.5px] text-ink-200">{t('bt.card.noClosed')}</span>
          )}
        </div>

        <div>
          <div className="flex min-h-10 items-center gap-3 border-b border-ink-600 px-4 py-2">
            <div className="shrink-0 text-[10px] font-semibold text-ink-100">{t('bt.card.assets')}</div>
            <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5 overflow-hidden">
              {set.assets.length ? (
                <>
                  {set.assets.slice(0, 3).map((asset) => (
                    <span key={asset} className="shrink-0 rounded border border-ink-600 px-1.5 py-0.5 font-mono text-[9.5px] font-medium text-ink-50">
                      {asset}
                    </span>
                  ))}
                  {set.assets.length > 3 && (
                    <span className="shrink-0 font-mono text-[10px] font-medium text-ink-100">
                      +{set.assets.length - 3}
                    </span>
                  )}
                </>
              ) : (
                <span className="font-mono text-[12px] text-ink-50">—</span>
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 divide-x divide-ink-600 border-b border-ink-600">
            <FooterMetric label={t('bt.card.startingCapital')} value={`$${set.capital.toLocaleString('en-US')}`} />
            <FooterMetric label={t('bt.card.riskPerTrade')} value={`${set.defaultRiskPct}%`} />
          </div>
        </div>

        <div className="mt-auto px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[10.5px] font-semibold text-ink-100">
              {t('bt.card.sample')} · {Math.min(d.count, SAMPLE_TARGET)} / {SAMPLE_TARGET}
            </span>
            <span className="text-[11.5px] font-semibold text-ink-50 transition-colors group-hover/tile:text-white">
              {t('bt.card.openAnalysis')} →
            </span>
          </div>
          <div className="mt-2 flex items-center gap-3">
            <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-ink-600">
              <div
                className="h-full rounded-full bg-ink-100 transition-[width] duration-500"
                style={{ width: `${sampleProgress}%` }}
              />
            </div>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation()
                onDelete()
              }}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-ink-600 text-ink-100 transition-colors hover:border-down/40 hover:bg-down/10 hover:text-down focus:outline-none focus-visible:ring-2 focus-visible:ring-down/40"
              aria-label={t('bt.deleteSet')} disabled={isReadonlyDemo()}
            >
              <Trash2 size={12} />
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  )
}

function RegistryStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="px-4 py-2.5">
      <div className="text-[8.5px] font-semibold uppercase tracking-[0.12em] text-ink-300">{label}</div>
      <div className="mt-1 font-mono text-[15px] font-semibold tabular-nums text-ink-50">{value}</div>
    </div>
  )
}

function CardMetric({
  label,
  value,
  color,
  primary = false,
}: {
  label: string
  value: string
  color?: string
  primary?: boolean
}) {
  return (
    <div className="min-w-0 border-b border-r border-ink-600 px-4 py-2.5 even:border-r-0 [&:nth-last-child(-n+2)]:border-b-0 xl:border-b-0 xl:[&:nth-child(2)]:border-r xl:[&:nth-child(4)]:border-r-0">
      <div className="text-[9.5px] font-semibold leading-tight text-ink-100">{label}</div>
      <div
        className={`mt-1 font-mono font-semibold tabular-nums text-ink-50 ${primary ? 'text-[16px]' : 'text-[14px]'}`}
        style={color ? { color } : undefined}
      >
        {value}
      </div>
    </div>
  )
}

function FooterMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 px-4 py-2.5">
      <div className="text-[9.5px] font-semibold leading-tight text-ink-100">{label}</div>
      <div className="mt-1 font-mono text-[12px] font-medium tabular-nums text-ink-50">{value}</div>
    </div>
  )
}

function AddSetTile({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group/add flex min-h-[352px] w-full flex-col items-center justify-center rounded-xl border border-dashed border-ink-500 bg-ink-900 text-ink-200 transition-colors hover:border-ink-300 hover:bg-ink-800 hover:text-ink-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-ink-300"
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-ink-500 transition-colors group-hover/add:border-ink-300">
        <Plus size={16} />
      </span>
      <span className="mt-3 text-[12px] font-semibold">{label}</span>
    </button>
  )
}

function fmtRange(from: string | null, to: string | null, lang: Lang): string {
  const loc = localeOf(lang)
  const f = (d: string | null) =>
    d
      ? new Date(d).toLocaleDateString(
          loc,
          lang === 'en'
            ? { day: 'numeric', month: 'short', year: 'numeric' }
            : { day: '2-digit', month: '2-digit', year: 'numeric' },
        )
      : null
  const a = f(from)
  const b = f(to)
  if (a && b) return `${a} – ${b}`
  return a || b || '—'
}
