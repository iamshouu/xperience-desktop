import { isReadonlyDemo } from '../../lib/demoSession'
import { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { motion } from 'motion/react'
import { ChevronLeft, Loader2, Plus, Trash2 } from 'lucide-react'
import ConfirmDialog from '../../components/ConfirmDialog'
import AddTradeModal from '../../components/AddTradeModal'
import BacktestTradeDetail from '../../components/BacktestTradeDetail'
import BacktestTradesTable from '../../components/backtests/BacktestTradesTable'
import { EquityChart, RDistributionChart } from '../../components/backtests/charts'
import { TerminalBackdrop, fmtR, toneOf } from '../../components/backtests/terminal'
import {
  Ledger,
  Projection,
  ReportSection,
  SessionSplit,
  SetupsBoard,
  SpecNum,
  TradeTape,
  VerdictBand,
  type Unit,
} from '../../components/backtests/report'
import { useT } from '../../hooks/useT'
import { useBacktestSets, useBacktestStats, useBacktestTrades } from '../../hooks/useBacktests'
import { deleteSetTrades, effectiveR, type ComputedBacktestTrade } from '../../lib/backtests'
import { formatMoney, type Currency } from '../../lib/profile'

export default function BacktestSetPage() {
  const { setId } = useParams<{ setId: string }>()
  const navigate = useNavigate()
  const { t } = useT()
  const { sets, loaded, update, remove } = useBacktestSets()
  const { trades, add, update: updateTrade, remove: removeTrade } = useBacktestTrades(setId)
  const [unit, setUnit] = useState<Unit>('R')
  const [view, setView] = useState<'report' | 'trades'>('report')
  const [modalOpen, setModalOpen] = useState(false)
  const [editTrade, setEditTrade] = useState<ComputedBacktestTrade | null>(null)
  const [detailTrade, setDetailTrade] = useState<ComputedBacktestTrade | null>(null)
  const [confirmDeleteSet, setConfirmDeleteSet] = useState(false)
  const [confirmDeleteTrade, setConfirmDeleteTrade] = useState<string | null>(null)

  const set = sets.find((s) => s.id === setId)
  const capital = set?.capital ?? 10000
  const stats = useBacktestStats(trades, capital, set?.defaultRiskPct ?? 0)

  if (!set) {
    if (!loaded) {
      return (
        <div className="flex justify-center py-20 text-ink-100">
          <Loader2 size={18} className="animate-spin" />
        </div>
      )
    }
    return <Navigate to="/app/backtests" replace />
  }

  const currency: Currency = 'USD'
  const fmtMoney = (n: number) =>
    `${n > 0 ? '+' : n < 0 ? '−' : ''}${formatMoney(Math.abs(n), currency)}`
  const fmtVal = unit === 'R' ? fmtR : fmtMoney
  /* Axis labels: terse, no sign, thousands folded to k — a gridline reads as
     a scale mark, not as a signed result. */
  const fmtAxis = (n: number) => {
    if (n === 0) return '0'
    const neg = n < 0
    const a = Math.abs(n)
    const body =
      unit === 'R'
        ? `${Number.isInteger(a) || a >= 10 ? Math.round(a) : a.toFixed(1)}R`
        : a >= 1000
          ? `$${(a / 1000).toFixed(a >= 10000 || Number.isInteger(a / 1000) ? 0 : 1)}k`
          : `$${Math.round(a)}`
    return `${neg ? '−' : ''}${body}`
  }
  const m = unit === 'R' ? stats.r : stats.money

  /* Projection resamples the set's own R outcomes; in money mode scale each
   * R by capital × the set's average per-trade risk. */
  const closedRs = trades.filter((tr) => tr.status === 'closed').map((tr) => effectiveR(tr))
  const risks = trades
    .filter((tr) => tr.status === 'closed')
    .map((tr) => tr.riskPct ?? set.defaultRiskPct)
    .filter((r) => r > 0)
  const avgRisk = risks.length ? risks.reduce((a, b) => a + b, 0) / risks.length : set.defaultRiskPct || 1
  const projScale = unit === 'R' ? 1 : capital * (avgRisk / 100)

  /* First / last trade dates for the spec line. */
  const dates = trades.map((tr) => tr.date).filter(Boolean).sort()
  const period =
    set.timingFrom || set.timingTo
      ? `${set.timingFrom || '…'} — ${set.timingTo || '…'}`
      : dates.length
        ? `${dates[0]} — ${dates[dates.length - 1]}`
        : null

  const openAdd = () => { setEditTrade(null); setModalOpen(true) }
  const openEdit = (tr: ComputedBacktestTrade) => { setEditTrade(tr); setModalOpen(true) }

  const doDeleteSet = () => {
    void deleteSetTrades(set.id)
    remove(set.id)
    void navigate('/app/backtests')
  }

  const seg = (active: boolean) =>
    [
      'rounded-md px-3.5 py-1.5 text-[12px] font-medium transition-colors',
      active ? 'bg-ink-50 text-ink-950 shadow-sm' : 'text-ink-200 hover:text-ink-50',
    ].join(' ')

  return (
    <TerminalBackdrop>
      <div className="pb-20 pt-16">
        {/* ─── Dossier head ─── */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="relative overflow-hidden rounded-xl border border-ink-600 bg-ink-800 shadow-[0_24px_64px_-48px_rgba(0,0,0,0.95)] [[data-theme=light]_&]:bg-ink-700">
            <div className="relative p-5 sm:p-6">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex min-w-0 items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => void navigate('/app/backtests')}
                    className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-ink-100 transition-colors hover:text-ink-50"
                  >
                    <ChevronLeft size={13} /> {t('bt.back')}
                  </button>
                  <span aria-hidden className="h-3 w-px bg-ink-500" />
                  <span className="truncate text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-100">
                    {t('bt.set.workspace')}
                  </span>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <div className="xp-segmented flex items-center gap-0.5 rounded-lg border border-ink-600 bg-ink-900 p-1">
                    {(['R', 'money'] as Unit[]).map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => setUnit(u)}
                        className={[
                          'flex h-8 min-w-9 items-center justify-center rounded-md px-2.5 font-mono text-[12px] font-bold transition-colors',
                          unit === u ? 'bg-ink-50 text-ink-950 shadow-sm' : 'text-ink-100 hover:bg-[rgb(var(--overlay)/0.05)] hover:text-ink-50',
                        ].join(' ')}
                        aria-pressed={unit === u}
                      >
                        {u === 'R' ? t('bt.unitR') : t('bt.unitMoney')}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={openAdd}
                    className="inline-flex h-10 items-center gap-2 rounded-lg bg-ink-50 px-4 text-[12.5px] font-semibold text-ink-950 shadow-sm transition-[background-color,transform] hover:bg-white active:scale-[0.98]" disabled={isReadonlyDemo()}
                  >
                    <Plus size={15} /> {t('bt.addTrade')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteSet(true)}
                    className="flex h-10 w-10 items-center justify-center rounded-lg border border-ink-600 bg-ink-900 text-ink-100 transition-colors hover:border-down/35 hover:bg-down/[0.07] hover:text-down"
                    aria-label={t('bt.deleteSet')} disabled={isReadonlyDemo()}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>

              <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1.08fr)_minmax(540px,0.92fr)] xl:items-stretch">
                <div className="flex min-w-0 flex-col justify-center py-1">
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-200">
                      {stats.count >= 30
                        ? t('bt.card.sampleReady')
                        : stats.count > 0
                          ? t('bt.card.sampleCollecting')
                          : t('bt.card.sampleEmpty')}
                    </span>
                    <span className="font-mono text-[10.5px] font-semibold tabular-nums text-ink-100">
                      {stats.count} · {t('bt.card.closed')}
                    </span>
                  </div>
                  <DebouncedInput
                    value={set.title}
                    onCommit={(v) => update(set.id, { title: v })}
                    placeholder={t('bt.titlePlaceholder')}
                    className="w-full bg-transparent text-[28px] font-semibold uppercase leading-[1.08] tracking-[-0.015em] text-ink-50 caret-ink-50 placeholder:text-ink-300 focus:outline-none sm:text-[34px]"
                  />
                  <DebouncedInput
                    multiline
                    value={set.description}
                    onCommit={(v) => update(set.id, { description: v })}
                    placeholder={t('bt.descPlaceholder')}
                    rows={2}
                    className="mt-3 w-full max-w-3xl resize-none bg-transparent text-[14.5px] font-medium leading-6 text-ink-100 caret-accent placeholder:text-ink-200 focus:outline-none"
                  />
                </div>

                <div className="overflow-hidden rounded-xl border border-ink-600 bg-ink-900 shadow-[inset_0_1px_0_rgb(var(--overlay)/0.025)]">
                  <div className="flex items-center border-b border-[rgb(var(--overlay)/0.08)] px-4 py-3">
                    <span className="text-[10.5px] font-semibold uppercase tracking-[0.13em] text-ink-50">
                      {t('bt.header.parameters')}
                    </span>
                  </div>
                  <div className="grid grid-cols-2">
                    <SpecField label={t('bt.card.startingCapital')} prefix="$">
                      <SpecNum
                        value={set.capital}
                        onCommit={(n) => update(set.id, { capital: n })}
                        width="7ch"
                      />
                    </SpecField>
                    <SpecField label={t('bt.card.riskPerTrade')} suffix="%">
                      <SpecNum
                        value={set.defaultRiskPct}
                        onCommit={(n) => update(set.id, { defaultRiskPct: n })}
                        width="3.5ch"
                      />
                    </SpecField>
                    <SpecField label={t('bt.card.assets')} static>
                      <span className="truncate font-mono text-[14px] font-semibold text-ink-50">
                        {(set.assets ?? []).length ? (set.assets ?? []).join(' · ') : '—'}
                      </span>
                    </SpecField>
                    <SpecField label={t('bt.card.period')} static>
                      <span className="truncate font-mono text-[13px] font-semibold tabular-nums text-ink-50">{period ?? '—'}</span>
                    </SpecField>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </motion.div>

        {trades.length === 0 ? (
          /* Frameless empty state — an inscription, not a card. */
          <div className="px-6 py-24 text-center">
            <p className="mx-auto max-w-md font-mono text-[12.5px] leading-relaxed text-ink-200">
              {t('bt.empty.trades')}
            </p>
            <button
              type="button"
              onClick={openAdd}
              className="mt-6 inline-flex items-center gap-1.5 rounded-lg bg-ink-50 px-4 py-2 font-mono text-[12.5px] font-medium text-ink-950 transition-colors hover:bg-white" disabled={isReadonlyDemo()}
            >
              <Plus size={15} /> {t('bt.addTrade')}
            </button>
          </div>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
            className="mt-5"
          >
            <div className="xp-segmented flex w-fit items-center gap-0.5 rounded-lg border border-[rgb(var(--overlay)/0.08)] bg-[rgb(var(--overlay)/0.04)] p-0.5">
              {(['report', 'trades'] as const).map((v) => (
                <button key={v} type="button" onClick={() => setView(v)} className={seg(view === v)} aria-pressed={view === v}>
                  {v === 'report' ? t('bt.report.tab.report') : `${t('bt.report.tab.trades')} · ${trades.length}`}
                </button>
              ))}
            </div>

            {view === 'report' ? (
              !stats.hasTrades ? (
                <div className="px-6 py-20 text-center">
                  <p className="mx-auto max-w-md font-mono text-[12.5px] leading-relaxed text-ink-200">
                    {t('bt.report.emptyClosed')}
                  </p>
                </div>
              ) : (
                <div className="mt-4 grid grid-cols-12 gap-4">
                  {/* Verdict */}
                  <VerdictBand stats={stats} m={m} unit={unit} fmtVal={fmtVal} className="col-span-12" />

                  {/* Equity + the tape */}
                  <ReportSection
                    title={t('bt.report.equity.title')}
                    className="col-span-12 xl:col-span-8"
                    meta={
                      <span className="hidden items-center gap-4 text-[11px] sm:inline-flex">
                        <span className="inline-flex items-center gap-2 text-ink-100">
                          <span aria-hidden className="h-2 w-2 rounded-[2px]" style={{ background: 'var(--color-up)' }} />
                          {t('bt.report.equity.peak')}
                        </span>
                        <span className="inline-flex items-center gap-2 text-ink-100">
                          <span aria-hidden className="h-2 w-2 rounded-[2px]" style={{ background: 'var(--color-down)' }} />
                          <span>{t('bt.report.equity.maxDd')}</span>
                          <strong className="font-mono font-semibold tabular-nums text-down">
                            −{fmtVal(m.maxDD).replace(/^[+−-]/, '')}
                          </strong>
                        </span>
                      </span>
                    }
                  >
                    <EquityChart points={m.equityPath} format={fmtVal} formatAxis={fmtAxis} height={350} />
                    <div className="mt-4">
                      <TradeTape trades={trades} onOpen={(tr) => setDetailTrade(tr)} />
                    </div>
                  </ReportSection>

                  {/* Ledger */}
                  <ReportSection title={t('bt.report.ledger.title')} meta={`${stats.count} ${t('bt.report.ledger.closed')}`} className="col-span-12 xl:col-span-4">
                    <Ledger
                      compact
                      rows={[
                        { label: t('bt.report.netResult'), value: fmtVal(m.sum), color: toneOf(m.sum) },
                        { label: t('bt.report.expectancyTrade'), value: fmtVal(m.expectancy), color: toneOf(m.expectancy) },
                        { label: t('bt.report.ledger.avgWin'), value: fmtVal(m.avgWin), color: 'var(--color-up)' },
                        { label: t('bt.report.ledger.avgLoss'), value: fmtVal(m.avgLoss), color: 'var(--color-down)' },
                        { label: t('bt.report.ledger.bestTrade'), value: fmtVal(m.best) },
                        { label: t('bt.report.ledger.worstTrade'), value: fmtVal(m.worst) },
                        {
                          label: t('bt.report.ledger.payoffRatio'),
                          value: m.avgLoss !== 0 ? (m.avgWin / Math.abs(m.avgLoss)).toFixed(2) : '∞',
                        },
                        {
                          label: t('bt.report.maxDrawdown'),
                          value: unit === 'R' ? `−${m.maxDD.toFixed(2)}R` : `−${formatMoney(m.maxDD, currency)} · ${m.maxDDPct.toFixed(1)}%`,
                          color: 'var(--color-down)',
                        },
                        { label: t('bt.report.ledger.currentStreak'), value: String(stats.streak) },
                        { label: t('bt.report.ledger.bestStreak'), value: String(stats.bestStreak) },
                      ]}
                    />
                  </ReportSection>

                  {/* Distribution | Projection */}
                  <ReportSection title={t('bt.report.distribution.title')} meta={`${stats.count} ${t('bt.report.trades')}`} className="col-span-12 lg:col-span-6">
                    <RDistributionChart buckets={stats.rBuckets} height={250} />
                  </ReportSection>
                  <ReportSection
                    title={t('bt.report.projection.title')}
                    meta={t('bt.report.projection.meta')}
                    className="relative z-30 col-span-12 !overflow-visible lg:col-span-6"
                  >
                    <Projection rs={closedRs} scale={projScale} fmtVal={fmtVal} fmtAxis={fmtAxis} />
                  </ReportSection>

                  {/* Setups */}
                  <ReportSection
                    title={t('bt.report.setup.title')}
                    meta={<span className="text-ink-100">{t('bt.report.setup.meta')}</span>}
                    className="col-span-12"
                  >
                    <SetupsBoard
                      trades={trades}
                      unit={unit}
                      fmtVal={fmtVal}
                      fmtAxis={fmtAxis}
                      capital={capital}
                      defaultRiskPct={set.defaultRiskPct}
                    />
                  </ReportSection>

                  {/* Sessions | Weekdays */}
                  <ReportSection
                    title={t('bt.report.session.title')}
                    meta={<span className="text-ink-100">{t('bt.report.session.meta')}</span>}
                    className="col-span-12 lg:col-span-6"
                  >
                    <SessionSplit
                      trades={trades}
                      unit={unit}
                      capital={capital}
                      defaultRiskPct={set.defaultRiskPct}
                      fmtVal={fmtVal}
                      fmtAxis={fmtAxis}
                      by="session"
                    />
                  </ReportSection>
                  <ReportSection
                    title={t('bt.report.weekday.title')}
                    meta={<span className="text-ink-100">{t('bt.report.weekday.meta')}</span>}
                    className="col-span-12 lg:col-span-6"
                  >
                    <SessionSplit trades={trades} unit={unit} capital={capital} defaultRiskPct={set.defaultRiskPct} fmtVal={fmtVal} by="weekday" />
                  </ReportSection>
                </div>
              )
            ) : (
              <div className="mt-8">
                <BacktestTradesTable
                  trades={trades}
                  unit={unit}
                  capital={capital}
                  defaultRiskPct={set.defaultRiskPct}
                  currency={currency}
                  onView={(tr) => setDetailTrade(tr)}
                  onEdit={openEdit}
                  onDelete={(id) => setConfirmDeleteTrade(id)}
                />
              </div>
            )}
          </motion.div>
        )}
      </div>

      <AddTradeModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        editTrade={editTrade}
        backtest={{
          setId: set.id,
          assets: set.assets ?? [],
          capital: set.capital,
          defaultRiskPct: set.defaultRiskPct,
          create: add,
          update: updateTrade,
        }}
      />
      <BacktestTradeDetail
        open={detailTrade !== null}
        trade={detailTrade ? trades.find((tr) => tr.id === detailTrade.id) ?? detailTrade : null}
        capital={capital}
        defaultRiskPct={set.defaultRiskPct}
        currency={currency}
        onClose={() => setDetailTrade(null)}
        onEdit={() => { const tr = detailTrade; setDetailTrade(null); if (tr) openEdit(tr) }}
        onDelete={() => { const id = detailTrade?.id; setDetailTrade(null); if (id) setConfirmDeleteTrade(id) }}
      />
      <ConfirmDialog
        open={confirmDeleteSet}
        tone="danger"
        title={t('bt.deleteTitle')}
        message={t('bt.deleteMessage')}
        confirmLabel={t('common.delete')}
        onConfirm={() => { setConfirmDeleteSet(false); doDeleteSet() }}
        onCancel={() => setConfirmDeleteSet(false)}
      />
      <ConfirmDialog
        open={confirmDeleteTrade !== null}
        tone="danger"
        title={t('common.delete')}
        confirmLabel={t('common.delete')}
        onConfirm={() => {
          if (confirmDeleteTrade) removeTrade(confirmDeleteTrade)
          setConfirmDeleteTrade(null)
        }}
        onCancel={() => setConfirmDeleteTrade(null)}
      />
    </TerminalBackdrop>
  )
}

/* A parameter cell in the spec line: dim caption on top, real-sized value
 * below. Editable ones get a surface + hover lift so they read as fields;
 * `static` ones are the same shape without the affordance, so the line stays
 * one visual row instead of a mix of chips and loose text. */
function SpecField({
  label,
  prefix,
  suffix,
  static: isStatic = false,
  children,
}: {
  label: string
  prefix?: string
  suffix?: string
  static?: boolean
  children: React.ReactNode
}) {
  return (
    <div
      className={[
        'relative min-w-0 border-b border-r border-ink-600 px-4 py-4 transition-colors sm:px-5 sm:py-[18px]',
        '[&:nth-child(2n)]:border-r-0 [&:nth-child(n+3)]:border-b-0',
        isStatic
          ? 'bg-transparent'
          : 'bg-transparent hover:bg-ink-800 focus-within:bg-ink-800',
      ].join(' ')}
    >
      <div className="truncate text-[10px] font-bold uppercase tracking-[0.15em] text-ink-100">
        {label}
      </div>
      <div className="mt-2 flex min-w-0 items-baseline overflow-hidden">
        {prefix && <span className="mr-1 shrink-0 font-mono text-sm font-semibold text-ink-100">{prefix}</span>}
        {children}
        {suffix && <span className="ml-1 shrink-0 font-mono text-sm font-semibold text-ink-100">{suffix}</span>}
      </div>
    </div>
  )
}

function DebouncedInput({
  value,
  onCommit,
  multiline = false,
  delay = 400,
  className,
  placeholder,
  rows,
}: {
  value: string
  onCommit: (v: string) => void
  multiline?: boolean
  delay?: number
  className?: string
  placeholder?: string
  rows?: number
}) {
  const [draft, setDraft] = useState(value)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const commitRef = useRef(onCommit)
  commitRef.current = onCommit

  useEffect(() => {
    if (timer.current) {
      clearTimeout(timer.current)
      timer.current = null
    }
    setDraft(value)
  }, [value])
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
  }, [])

  const change = (v: string) => {
    setDraft(v)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => commitRef.current(v), delay)
  }
  const flush = () => {
    if (timer.current) {
      clearTimeout(timer.current)
      timer.current = null
    }
    if (draft !== value) commitRef.current(draft)
  }

  return multiline ? (
    <textarea
      value={draft}
      onChange={(e) => change(e.target.value)}
      onBlur={flush}
      placeholder={placeholder}
      rows={rows}
      className={className} readOnly={isReadonlyDemo()}
    />
  ) : (
    <input
      value={draft}
      onChange={(e) => change(e.target.value)}
      onBlur={flush}
      placeholder={placeholder}
      className={className} readOnly={isReadonlyDemo()}
    />
  )
}
