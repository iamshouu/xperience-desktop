import { isReadonlyDemo } from '../../lib/demoSession'
import { noteReturnDestination } from '../../lib/noteWorkspace'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { motion } from 'motion/react'
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Calendar,
  ChartNoAxesCombined,
  ChevronDown,
  Expand,
  ImagePlus,
  Loader2,
  Pencil,
  Share2,
  Trash2,
} from 'lucide-react'
import TickerLogo from '../../components/TickerLogo'
import AddTradeModal from '../../components/AddTradeModal'
import TradeChart from '../../components/TradeChart'
import ShareTradeModal from '../../components/ShareTradeModal'
import ImageLightbox from '../../components/ImageLightbox'
import StorageImage from '../../components/StorageImage'
import ConfirmDialog from '../../components/ConfirmDialog'
import AutoTextarea from '../../components/ui/AutoTextarea'
import { useT } from '../../hooks/useT'
import { useTradingPlans } from '../../hooks/useTradingPlans'
import { useTheme } from '../../hooks/useTheme'
import { useTradesQuery } from '../../hooks/useTrades'
import { useAccounts } from '../../hooks/useAccounts'
import { useProfile } from '../../hooks/useProfile'
import { pnlFor } from '../../hooks/useDashboardData'
import { formatMoney, formatPrice, formatSize } from '../../lib/profile'
import { uploadImage } from "../../desktop/media"
import { getCustomOptions } from '../../lib/customOptions'
import { localeOf, type Lang } from '../../lib/i18n'
import {
  updateTrade,
  deleteTrade,
  realizedR,
  formatHold,
  CHART_KINDS,
  ENTRY_CHECKLIST,
  QUALITY_GRADES,
  RISK_MINDSET,
  optionLabel,
  SESSION_LABELS,
  type TradePsych,
  type TradeResult,
  type TradeScreenshot,
} from '../../lib/trades'

// Experimental trade workspace. Set to false for an instant project-wide
// rollback, or append ?detail=legacy to compare a single trade with v1.
const TRADE_DETAIL_EXPERIMENT = true

const newId = () =>
  crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`

function fmtDate(iso: string, lang: Lang) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return new Intl.DateTimeFormat(localeOf(lang), {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(d)
}

type Tone = 'up' | 'down' | 'accent'
const INSIGHT_TONE: Record<Tone, string> = {
  up: 'border-up/25 bg-up/[0.06] text-up',
  down: 'border-down/25 bg-down/[0.06] text-down',
  accent: 'border-accent/30 bg-accent/[0.06] text-accent',
}

function planInsight(
  result: TradeResult | null,
  followedPlan: 'yes' | 'partly' | 'no' | null | undefined,
  t: (k: string) => string,
): { text: string; tone: Tone } | null {
  if (!result || result === 'be' || !followedPlan) return null
  if (followedPlan === 'partly') return { text: t('td.insight.partial'), tone: 'accent' }
  if (result === 'win' && followedPlan === 'no') return { text: t('td.insight.luckyWin'), tone: 'down' }
  if (result === 'lose' && followedPlan === 'yes') return { text: t('td.insight.disciplinedLoss'), tone: 'up' }
  if (result === 'win' && followedPlan === 'yes') return { text: t('td.insight.cleanWin'), tone: 'up' }
  if (result === 'lose' && followedPlan === 'no') return { text: t('td.insight.planBrokeLoss'), tone: 'down' }
  return null
}

export default function TradeDetailPage() {
  const { tradeId } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const notesReturnTo = noteReturnDestination(location.state)
  const backDestination = notesReturnTo ?? '/app/trades'
  const [searchParams] = useSearchParams()
  const { t, lang } = useT()
  const { theme } = useTheme()
  const light = theme === 'light'
  const { trades, loading: tradesLoading } = useTradesQuery()
  const accounts = useAccounts()
  const { plans } = useTradingPlans()
  const [profile] = useProfile()
  const fileRef = useRef<HTMLInputElement>(null)

  const [editing, setEditing] = useState(false)
  const [sharing, setSharing] = useState(false)
  const [lightbox, setLightbox] = useState<number | null>(null)
  const [uploading, setUploading] = useState(false)
  const [desc, setDesc] = useState('')
  const [saveError, setSaveError] = useState(false)
  const [chartFor, setChartFor] = useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<null | { type: 'trade' } | { type: 'screenshot'; id: string }>(null)

  const trade = trades.find((t) => t.id === tradeId)

  const tradeNumber = useMemo(() => {
    // Per-month numbering by trade date — matches the journal list.
    if (!trade) return 0
    const mk = (iso: string) => {
      const d = new Date(iso)
      return Number.isNaN(d.getTime())
        ? iso
        : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    }
    const month = mk(trade.date)
    const sameMonth = trades
      .filter((t) => mk(t.date) === month)
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.createdAt - b.createdAt))
    return sameMonth.findIndex((t) => t.id === tradeId) + 1
  }, [trades, tradeId, trade])

  const seededFor = useRef<string | null>(null)
  useEffect(() => {
    if (trade && seededFor.current !== tradeId) {
      seededFor.current = tradeId ?? null
      setDesc(trade.notes ?? '')
    }
  }, [trade, tradeId])

  const uploadScreenshots = useCallback(async (files: File[]) => {
    if (isReadonlyDemo()) return
    if (!trade) return
    const images = files.filter((file) => file.type.startsWith('image/'))
    if (images.length === 0) return
    setUploading(true)
    setSaveError(false)
    try {
      const added: TradeScreenshot[] = []
      for (const file of images) {
        const { url } = await uploadImage(file, trade.id)
        added.push({ id: newId(), url, caption: '' })
      }
      if (added.length) {
        await updateTrade(trade.id, {
          screenshots: [...(trade.screenshots ?? []), ...added],
        })
      }
    } catch {
      setSaveError(true)
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }, [trade])

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (!trade || editing) return
      const files = Array.from(e.clipboardData?.items ?? [])
        .filter((it) => it.kind === 'file' && it.type.startsWith('image/'))
        .map((it) => it.getAsFile())
        .filter((f): f is File => !!f)
      if (!files.length) return
      e.preventDefault()
      void uploadScreenshots(files)
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [editing, trade, uploadScreenshots])

  if (!trade) {
    if (tradesLoading) {
      return (
        <div className="mt-24 flex flex-col items-center justify-center gap-3 text-center">
          <Loader2 size={22} className="animate-spin text-ink-100" />
          <p className="text-[13px] text-ink-100">{t('td.loading')}</p>
        </div>
      )
    }
    return (
      <div className="mt-24 flex flex-col items-center justify-center gap-4 text-center">
        <p className="text-[15px] text-ink-100">{t('td.notFound')}</p>
        <button
          onClick={() => navigate(backDestination)}
          className="inline-flex items-center gap-2 rounded-lg border border-[rgb(var(--overlay)/0.08)] px-4 py-2 text-[13px] text-ink-100 hover:bg-[rgb(var(--overlay)/0.04)]"
        >
          <ArrowLeft size={14} /> {notesReturnTo ? (lang === 'ru' ? 'Назад к заметке' : lang === 'uk' ? 'Назад до нотатки' : 'Back to note') : t('td.backToJournal')}
        </button>
      </div>
    )
  }

  const account = trade.accountId ? accounts.find((a) => a.id === trade.accountId) : null
  const capital = account?.capital ?? profile.capital
  const pnl = pnlFor(trade, capital)
  const pnlPct = pnl != null && capital > 0 ? (pnl / capital) * 100 : null
  const rDisplay = trade.status === 'closed' ? realizedR(trade) : (trade.rr ?? null)
  const screenshots = trade.screenshots ?? []
  const psych: TradePsych = trade.psych ?? {}

  const safeUpdate = (patch: Parameters<typeof updateTrade>[1]) => {
    if (isReadonlyDemo()) return
    setSaveError(false)
    updateTrade(trade.id, patch).catch(() => setSaveError(true))
  }

  const handleDeleteTrade = () => setPendingDelete({ type: 'trade' })

  const performDelete = () => {
    const p = pendingDelete
    setPendingDelete(null)
    if (!p) return
    if (p.type === 'trade') {
      deleteTrade(trade.id)
        .then(() => navigate(backDestination))
        .catch(() => setSaveError(true))
    } else {
      safeUpdate({ screenshots: screenshots.filter((x) => x.id !== p.id) })
    }
  }

  const handlePickFiles = (files: FileList | null) => {
    if (files && files.length) void uploadScreenshots(Array.from(files))
  }

  const resultLabel =
    trade.status === 'open'
      ? t('td.inProgress')
      : trade.status === 'skipped'
        ? t('trades.pill.skipped')
        : trade.effectiveResult === 'win'
          ? t('td.win')
          : trade.effectiveResult === 'lose'
            ? t('td.lose')
            : trade.effectiveResult === 'be'
              ? 'B/E'
              : '—'
  const resultTone =
    trade.status === 'open'
      ? light
        ? 'border-sky-600/35 bg-sky-500/15 text-sky-700'
        : 'border-sky-400/25 bg-sky-400/10 text-sky-300'
      : trade.status === 'skipped'
        ? 'border border-[rgb(var(--overlay)/0.14)] bg-[rgb(var(--overlay)/0.04)] text-ink-100'
        : trade.effectiveResult === 'win'
          ? 'bg-up/15 text-up'
          : trade.effectiveResult === 'lose'
            ? 'bg-down/15 text-down'
            : trade.effectiveResult === 'be'
              ? 'bg-[rgb(var(--overlay)/0.06)] text-be'
              : 'bg-[rgb(var(--overlay)/0.06)] text-ink-100'

  const timeRange =
    trade.entryTime || trade.exitTime
      ? `${trade.entryTime || '--:--'} → ${trade.exitTime || '--:--'}`
      : '—'
  const isMultiDay = !!trade.exitDate && trade.exitDate !== trade.date
  const holdLabel = formatHold(trade.holdMs, { d: t('td.dur.d'), h: t('td.dur.h'), m: t('td.dur.m') })
  const hasTime = !!(trade.entryTime || trade.exitTime)

  const pnlTone = pnl == null ? 'text-ink-100' : pnl > 0 ? 'text-up' : pnl < 0 ? 'text-down' : 'text-ink-100'

  const stats: { label: string; value: ReactNode; tone?: string }[] = [
    { label: t('td.entry'), value: formatPrice(trade.entry) },
    { label: t('td.exit'), value: formatPrice(trade.exit) },
    { label: t('td.stopLoss'), value: formatPrice(trade.stop) },
    { label: t('td.takeProfit'), value: formatPrice(trade.takeProfit) },
    { label: t('td.size'), value: formatSize(trade.size) },
    { label: t('td.risk'), value: trade.riskPct != null ? `${trade.riskPct.toFixed(2)}%` : '—' },
    { label: 'R/R', value: rDisplay != null ? `${rDisplay >= 0 ? '+' : '−'}${Math.abs(rDisplay).toFixed(2)}R` : '—' },
  ]

  const thesisRows = [
    { label: t('td.setupTag'), value: trade.setup },
    { label: t('td.htfPoi'), value: trade.htfPoi },
    { label: t('td.ltfEntry'), value: trade.ltfEntry },
  ].filter((r) => r.value?.trim())
  const hasThesis = thesisRows.length > 0 || !!psych.setupNote?.trim()

  const mistakes = psych.mistakes ?? []
  const checklist = psych.checklist ?? []
  const checklistTotal = new Set([...ENTRY_CHECKLIST, ...getCustomOptions('checklist'), ...checklist]).size
  const mindsetBefore = psych.mindsetBefore ?? []
  const mindsetAfter = psych.mindsetAfter ?? []
  const insight = planInsight(trade.effectiveResult, psych.followedPlan, t)
  const hasProcess =
    !!psych.quality ||
    psych.confidence != null ||
    psych.executionRating != null ||
    !!psych.followedPlan ||
    checklist.length > 0
  const hasReview =
    mistakes.length > 0 ||
    hasProcess ||
    !!insight ||
    mindsetBefore.length > 0 ||
    mindsetAfter.length > 0 ||
    !!psych.reviewNote?.trim()

  if (!TRADE_DETAIL_EXPERIMENT || searchParams.get('detail') === 'legacy') return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className="mx-auto mt-16 max-w-[1400px]"
    >
      <div className="flex items-center justify-between gap-3">
        <button
          onClick={() => navigate(backDestination)}
          className="inline-flex items-center gap-2 rounded-lg border border-[rgb(var(--overlay)/0.06)] px-3 py-2 text-[12.5px] text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.04)] hover:text-ink-50"
        >
          <ArrowLeft size={14} /> {notesReturnTo ? (lang === 'ru' ? 'К заметке' : lang === 'uk' ? 'До нотатки' : 'Back to note') : t('td.journal')}
        </button>
        <div className="flex items-center gap-2">
          <button
            onClick={handleDeleteTrade}
            aria-label={t('td.deleteTrade')}
            title={t('td.deleteTrade')}
            className="inline-flex items-center justify-center rounded-lg border border-[rgb(var(--overlay)/0.06)] p-2 text-ink-100 transition-colors hover:border-down/40 hover:bg-down/10 hover:text-down" disabled={isReadonlyDemo()}
          >
            <Trash2 size={14} />
          </button>
          {trade.status !== 'skipped' && (
            <button
              onClick={() => setSharing(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-[rgb(var(--overlay)/0.06)] px-3 py-2 text-[12.5px] text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.04)] hover:text-ink-50"
            >
              <Share2 size={14} />
              {t('td.share')}
            </button>
          )}
          <button
            onClick={() => setEditing(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-ink-50 px-3.5 py-2 text-[12.5px] font-medium text-ink-950 transition-colors hover:bg-white" disabled={isReadonlyDemo()}
          >
            <Pencil size={13} /> {t('common.edit')}
          </button>
        </div>
      </div>

      <Card className="mt-4 p-6">
        <div className="flex flex-wrap items-start gap-4">
          <TickerLogo symbol={trade.symbol} size={40} />
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <h1 className="text-[24px] font-semibold tracking-tight text-ink-50">{trade.symbol}</h1>
              <span className="font-mono text-[12px] text-ink-100">#{tradeNumber || '?'}</span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
              <Calendar size={15} strokeWidth={1.75} className="text-ink-100" />
              <span className="text-[16px] font-semibold tracking-tight text-ink-50">
                {fmtDate(trade.date, lang)}
              </span>
              {isMultiDay ? (
                <>
                  <ArrowRight size={15} className="text-ink-100" />
                  <span className="text-[16px] font-semibold tracking-tight text-ink-50">
                    {fmtDate(trade.exitDate!, lang)}
                  </span>
                </>
              ) : (
                hasTime && (
                  <span className="font-mono text-[13.5px] text-ink-100">· {timeRange}</span>
                )
              )}
              {holdLabel && (
                <span className="rounded-md bg-[rgb(var(--overlay)/0.05)] px-2 py-0.5 font-mono text-[12.5px] text-ink-100">
                  {holdLabel}
                </span>
              )}
            </div>
            {trade.status === 'skipped' && trade.skipReason && (
              <div className="mt-1 text-[12px] text-ink-100">
                {t('td.skipReason')}: {optionLabel(trade.skipReason, lang)}
              </div>
            )}
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-2">
            <span
              className={[
                'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[12.5px] font-medium',
                trade.side === 'long' ? 'bg-up/10 text-up' : 'bg-down/10 text-down',
              ].join(' ')}
            >
              {trade.side === 'long' ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
              {trade.side === 'long' ? t('td.long') : t('td.short')}
            </span>
            <span className={['rounded-md px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.12em]', resultTone].join(' ')}>
              {resultLabel}
            </span>
            {trade.session && (
              <span className="rounded-md bg-[rgb(var(--overlay)/0.04)] px-2.5 py-1 text-[12px] text-ink-100">
                {SESSION_LABELS[trade.session]}
              </span>
            )}
            {account && (
              <span className="rounded-md bg-[rgb(var(--overlay)/0.04)] px-2.5 py-1 text-[12px] text-ink-100">{account.name}</span>
            )}
            {(() => {
              const plan = trade.planId ? plans.find((p) => p.id === trade.planId) : null
              if (!plan) return null
              return (
                <button
                  type="button"
                  onClick={() => navigate(`/app/plans/${plan.id}`)}
                  title={t('td.planLink')}
                  className="rounded-md border border-[rgb(var(--overlay)/0.12)] bg-[rgb(var(--overlay)/0.03)] px-2.5 py-1 text-[12px] text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.07)]"
                >
                  {plan.symbol ? `${plan.symbol} · ${plan.title}` : plan.title}
                </button>
              )
            })()}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-end gap-x-5 gap-y-2 border-t border-[rgb(var(--overlay)/0.06)] pt-5">
          <div>
            <div className="text-[9.5px] uppercase tracking-[0.18em] text-ink-100">P&amp;L</div>
            <div className={['mt-1 font-mono text-[34px] font-semibold leading-none tracking-tight tabular-nums', pnlTone].join(' ')}>
              {pnl == null ? '—' : `${pnl > 0 ? '+' : pnl < 0 ? '−' : ''}${formatMoney(Math.abs(pnl), profile.currency)}`}
            </div>
          </div>
          {pnlPct != null && (
            <div className={['pb-0.5 font-mono text-[16px] tabular-nums', pnlTone].join(' ')}>
              {pnlPct > 0 ? '+' : pnlPct < 0 ? '−' : ''}{Math.abs(pnlPct).toFixed(2)}%
            </div>
          )}
          {rDisplay != null && (
            <div className="pb-0.5 font-mono text-[16px] tabular-nums text-ink-100">
              {rDisplay >= 0 ? '+' : '−'}{Math.abs(rDisplay).toFixed(2)}R
            </div>
          )}
        </div>
      </Card>

      <div className="mt-3 grid items-start gap-3 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <Eyebrow>{t('td.process')}</Eyebrow>
          <div className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[rgb(var(--overlay)/0.06)] bg-[rgb(var(--overlay)/0.04)] sm:grid-cols-4">
            {stats.map((s) => (
              <div key={s.label} className="bg-ink-900/40 px-4 py-3">
                <div className="text-[9.5px] uppercase tracking-[0.18em] text-ink-100">{s.label}</div>
                <div className={['mt-1 font-mono text-[15px]', s.tone ?? 'text-ink-50'].join(' ')}>{s.value}</div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between gap-2">
            <Eyebrow>{t('td.performance')}</Eyebrow>
            {hasReview && (
              <button
                onClick={() => setEditing(true)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[rgb(var(--overlay)/0.08)] px-2.5 py-1 text-[11.5px] font-medium text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.05)] hover:text-ink-50" disabled={isReadonlyDemo()}
              >
                <Pencil size={11} /> {t('common.edit')}
              </button>
            )}
          </div>

          {!hasReview ? (
            <div className="mt-4 rounded-xl border border-dashed border-[rgb(var(--overlay)/0.10)] bg-[rgb(var(--overlay)/0.01)] px-4 py-6 text-center">
              <p className="text-[12.5px] font-medium text-ink-100">{t('td.noReview')}</p>
              <p className="mt-1.5 text-[11.5px] leading-snug text-ink-100">{t('td.noReviewHint')}</p>
              <button
                onClick={() => setEditing(true)}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-[rgb(var(--overlay)/0.10)] px-3 py-1.5 text-[12px] font-medium text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.05)]" disabled={isReadonlyDemo()}
              >
                <Pencil size={12} /> {t('common.edit')}
              </button>
            </div>
          ) : (
            <div className="mt-4 flex flex-col gap-5">
              {insight && (
                <div className={['rounded-xl border px-3.5 py-3 text-[12.5px] leading-snug', INSIGHT_TONE[insight.tone]].join(' ')}>
                  {insight.text}
                </div>
              )}

              <div>
                <SubLabel>{t('td.mistakes')}</SubLabel>
                {mistakes.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {mistakes.map((m) => (
                      <span
                        key={m}
                        className="rounded-md border border-down/40 bg-down/10 px-2.5 py-1 text-[11.5px] font-medium text-down"
                      >
                        {optionLabel(m, lang)}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-[12.5px] font-medium text-up">
                    {t('td.cleanExecution')}
                    <span className="ml-1.5 font-normal text-ink-100">· {t('td.cleanExecutionHint')}</span>
                  </p>
                )}
              </div>

              {hasProcess && (
                <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[rgb(var(--overlay)/0.06)] bg-[rgb(var(--overlay)/0.04)]">
                  {psych.quality && (
                    <Metric label={t('td.quality')}>
                      <QualityBadge grade={psych.quality} />
                    </Metric>
                  )}
                  {psych.followedPlan && (
                    <Metric label={t('td.followedPlan')}>
                      <span
                        className={[
                          'font-mono text-[14px]',
                          psych.followedPlan === 'yes' ? 'text-up' : psych.followedPlan === 'no' ? 'text-down' : 'text-accent',
                        ].join(' ')}
                      >
                        {t(`td.plan.${psych.followedPlan}`)}
                      </span>
                    </Metric>
                  )}
                  {psych.confidence != null && (
                    <Metric label={t('td.confidence')}>
                      <span className="font-mono text-[14px] text-ink-50">{psych.confidence}<span className="text-ink-100">/5</span></span>
                    </Metric>
                  )}
                  {psych.executionRating != null && (
                    <Metric label={t('td.execution')}>
                      <span className="font-mono text-[14px] text-ink-50">{psych.executionRating}<span className="text-ink-100">/5</span></span>
                    </Metric>
                  )}
                  {checklist.length > 0 && (
                    <Metric label={t('td.rules')}>
                      <span className="font-mono text-[14px] text-ink-50">
                        {checklist.length}
                        <span className="text-ink-100">/{checklistTotal}</span>
                      </span>
                    </Metric>
                  )}
                </div>
              )}

              {(mindsetBefore.length > 0 || mindsetAfter.length > 0) && (
                <div className="flex flex-col gap-3">
                  {mindsetBefore.length > 0 && (
                    <div>
                      <SubLabel>{t('td.mindsetBefore')}</SubLabel>
                      <MoodChips tags={mindsetBefore} />
                    </div>
                  )}
                  {mindsetAfter.length > 0 && (
                    <div>
                      <SubLabel>{t('td.mindsetAfter')}</SubLabel>
                      <MoodChips tags={mindsetAfter} />
                    </div>
                  )}
                </div>
              )}

              {psych.reviewNote?.trim() && (
                <div>
                  <SubLabel>{t('td.lessons')}</SubLabel>
                  <p className="mt-2 whitespace-pre-wrap text-[13px] leading-relaxed text-ink-100">{psych.reviewNote}</p>
                </div>
              )}
            </div>
          )}
        </Card>
      </div>

      <Card className="mt-3 p-4">
        <TradeChart
          trade={trade}
          timezone={profile.timezone}
          heightClass="h-[380px] sm:h-[460px] lg:h-[560px]"
        />
      </Card>

      <div className={['mt-3 grid gap-3', hasThesis ? 'lg:grid-cols-2' : ''].join(' ')}>
        {hasThesis && (
          <Card className="p-6">
            <Eyebrow>{t('td.thesis')}</Eyebrow>
            <div className="mt-4 flex flex-col gap-3.5">
              {thesisRows.map((r) => (
                <div key={r.label}>
                  <div className="text-[10px] uppercase tracking-[0.16em] text-ink-100">{r.label}</div>
                  <div className="mt-1 text-[13.5px] leading-relaxed text-ink-100">{r.value}</div>
                </div>
              ))}
              {psych.setupNote?.trim() && (
                <div>
                  <div className="text-[10px] uppercase tracking-[0.16em] text-ink-100">{t('td.setupNotes')}</div>
                  <p className="mt-1 whitespace-pre-wrap text-[13.5px] leading-relaxed text-ink-100">{psych.setupNote}</p>
                </div>
              )}
            </div>
          </Card>
        )}

        <Card className="p-6">
          <Eyebrow>{t('td.notes')}</Eyebrow>
          <AutoTextarea
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            onBlur={() => {
              if (desc.trim() !== (trade.notes ?? '').trim()) safeUpdate({ notes: desc.trim() })
            }}
            placeholder={t('td.descriptionPlaceholder')}
            className={`mt-3 w-full rounded-lg border border-[rgb(var(--overlay)/0.06)] bg-[rgb(var(--overlay)/0.02)] px-3.5 py-3 text-[13.5px] leading-relaxed text-ink-100 placeholder:text-ink-400 focus:border-accent-dim focus:outline-none ${hasThesis ? 'min-h-[9rem]' : 'min-h-[7rem]'}`}
          />
        </Card>
      </div>

      <Card className="mt-3 p-6">
        <div className="flex items-center justify-between gap-3">
          <Eyebrow>
            {t('td.screenshots')} {screenshots.length > 0 && <span className="text-ink-100">· {screenshots.length}</span>}
          </Eyebrow>
          <button
            onClick={() => fileRef.current?.click()}
            disabled={isReadonlyDemo() || (uploading)}
            className="inline-flex items-center gap-2 rounded-lg border border-[rgb(var(--overlay)/0.08)] bg-[rgb(var(--overlay)/0.02)] px-3.5 py-2 text-[12.5px] font-medium text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.05)] disabled:opacity-50"
          >
            <ImagePlus size={14} />
            {uploading ? t('td.uploading') : t('td.addScreenshot')}
          </button>
        </div>

        {screenshots.length === 0 ? (
          <button
            onClick={() => fileRef.current?.click()}
            className="mt-4 flex h-40 w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[rgb(var(--overlay)/0.10)] bg-[rgb(var(--overlay)/0.01)] text-ink-100 transition-colors hover:border-accent-dim/50 hover:bg-[rgb(var(--overlay)/0.02)] hover:text-ink-100" disabled={isReadonlyDemo()}
          >
            <ImagePlus size={24} strokeWidth={1.5} />
            <span className="text-[12.5px]">{t('td.addScreenshotsPrompt')}</span>
          </button>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
            {screenshots.map((s, idx) => (
              <div key={s.id} className="overflow-hidden rounded-xl border border-[rgb(var(--overlay)/0.08)] bg-[rgb(var(--overlay)/0.02)]">
                {(s.kind || s.timeframe) && (
                  /* The label lives on the card header, not on the shot — always
                   * legible no matter how light or dark the chart image is. */
                  <div className="flex items-center gap-2 border-b border-[rgb(var(--overlay)/0.06)] px-3.5 py-2.5">
                    {s.kind && (
                      <span className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-ink-50">
                        {CHART_KINDS.find((k) => k.id === s.kind)?.label}
                      </span>
                    )}
                    {s.kind && s.timeframe && <span className="text-ink-100">·</span>}
                    {s.timeframe && (
                      <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-100">
                        {s.timeframe}
                      </span>
                    )}
                  </div>
                )}
                <div className="group relative">
                  <button
                    type="button"
                    onClick={() => setLightbox(idx)}
                    className="block w-full cursor-zoom-in"
                    aria-label={t('td.viewFullScreenshot')}
                  >
                    <StorageImage src={s.url} alt={s.caption || t('td.tradeScreenshot')} className="max-h-[420px] w-full object-contain" draggable={false} />
                    <span className="pointer-events-none absolute right-2 bottom-2 flex items-center gap-1 rounded-md bg-black/55 px-2 py-1 text-[10px] uppercase tracking-wider text-white/90 opacity-0 backdrop-blur transition-opacity group-hover:opacity-100">
                      <Expand size={11} /> {t('td.view')}
                    </span>
                  </button>
                  <button
                    onClick={() => setPendingDelete({ type: 'screenshot', id: s.id })}
                    className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-md bg-black/60 text-white/90 opacity-0 backdrop-blur transition-opacity hover:bg-down/70 hover:text-white group-hover:opacity-100"
                    aria-label={t('td.removeScreenshot')} disabled={isReadonlyDemo()}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
                <AutoTextarea
                  defaultValue={s.caption}
                  onBlur={(e) => {
                    const caption = e.target.value
                    if (caption !== s.caption) {
                      safeUpdate({ screenshots: screenshots.map((x) => (x.id === s.id ? { ...x, caption } : x)) })
                    }
                  }}
                  placeholder={t('td.captionPlaceholder')}
                  className="w-full border-t border-[rgb(var(--overlay)/0.06)] bg-transparent px-3.5 py-2.5 text-[13px] text-ink-100 placeholder:text-ink-400 focus:outline-none min-h-[2.75rem]"
                />
              </div>
            ))}
          </div>
        )}
      </Card>

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => handlePickFiles(e.target.files)} readOnly={isReadonlyDemo()}
      />

      <AddTradeModal open={editing} onClose={() => setEditing(false)} editTrade={trade} />
      <ShareTradeModal
        open={sharing}
        onClose={() => setSharing(false)}
        trade={trade}
        capital={capital}
        currency={profile.currency}
      />
      <ImageLightbox shots={screenshots} index={lightbox} onClose={() => setLightbox(null)} />
      <ConfirmDialog
        open={!!pendingDelete}
        tone="danger"
        title={pendingDelete?.type === 'screenshot' ? t('td.removeScreenshot') : t('td.deleteTrade')}
        message={pendingDelete?.type === 'screenshot' ? t('td.removeScreenshotConfirm') : t('td.deleteConfirm')}
        confirmLabel={t('common.delete')}
        onConfirm={performDelete}
        onCancel={() => setPendingDelete(null)}
      />

      {saveError && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="fixed bottom-6 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-2.5 rounded-xl border border-down/40 bg-[var(--color-popover)] px-4 py-2.5 shadow-[0_18px_44px_-18px_rgba(0,0,0,0.6)]"
        >
          <AlertTriangle size={15} className="text-down" />
          <span className="text-[12.5px] text-ink-100">{t('td.saveFailed')}</span>
          <button
            onClick={() => setSaveError(false)}
            className="ml-1 text-[12px] font-medium text-ink-100 hover:text-ink-50"
          >
            {t('common.dismiss')}
          </button>
        </motion.div>
      )}
    </motion.div>
  )

  const chartOpen = chartFor === trade.id
  const resultTextTone = trade.status === 'skipped'
    ? 'text-ink-200'
    : trade.effectiveResult === 'win'
      ? 'text-up'
      : trade.effectiveResult === 'lose'
        ? 'text-down'
        : trade.effectiveResult === 'be'
          ? 'text-be'
          : 'text-ink-200'

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.28 }}
      className="mx-auto mt-14 w-full max-w-[1580px] pb-16"
    >
      <nav className="flex flex-wrap items-center justify-between gap-3" aria-label={t('td.tradeDetail')}>
        <button
          onClick={() => navigate(backDestination)}
          className="inline-flex items-center gap-2 py-2 text-[12.5px] font-medium text-ink-200 transition-colors hover:text-ink-50"
        >
          <ArrowLeft size={14} /> {notesReturnTo ? (lang === 'ru' ? 'К заметке' : lang === 'uk' ? 'До нотатки' : 'Back to note') : t('td.journal')}
        </button>
        <div className="flex items-center gap-1 sm:gap-3">
          <button
            onClick={handleDeleteTrade}
            aria-label={t('td.deleteTrade')}
            title={t('td.deleteTrade')}
            className="flex h-9 w-9 items-center justify-center text-ink-300 transition-colors hover:text-down" disabled={isReadonlyDemo()}
          >
            <Trash2 size={15} />
          </button>
          {trade.status !== 'skipped' && (
            <button
              onClick={() => setSharing(true)}
              className="inline-flex items-center gap-2 px-2 py-2 text-[12.5px] font-medium text-ink-200 transition-colors hover:text-ink-50"
            >
              <Share2 size={14} /> {t('td.share')}
            </button>
          )}
          <button
            onClick={() => setEditing(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-ink-50 px-4 py-2 text-[12.5px] font-semibold text-ink-950 transition-colors hover:bg-white [[data-theme=light]_&]:hover:bg-ink-100" disabled={isReadonlyDemo()}
          >
            <Pencil size={13} /> {t('common.edit')}
          </button>
        </div>
      </nav>

      <header className="mt-7 border-b border-[var(--color-border)] pb-8">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-4">
              <TickerLogo symbol={trade.symbol} size={48} />
              <div className="min-w-0">
                <div className="flex min-w-0 items-baseline gap-3">
                  <h1 className="truncate text-[42px] font-semibold leading-[0.92] tracking-[-0.055em] text-ink-50 sm:text-[52px] lg:text-[60px]">
                    {trade.symbol}
                  </h1>
                  <span className="shrink-0 font-mono text-[13px] text-ink-300">#{tradeNumber || '?'}</span>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-[12.5px] text-ink-200">
                  <span>{fmtDate(trade.date, lang)}</span>
                  {isMultiDay && (
                    <>
                      <ArrowRight size={13} className="text-ink-400" />
                      <span>{fmtDate(trade.exitDate!, lang)}</span>
                    </>
                  )}
                  {hasTime && <span className="font-mono tabular-nums">{timeRange}</span>}
                  {holdLabel && <span className="font-mono tabular-nums">{holdLabel}</span>}
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px]">
              <span className={['inline-flex items-center gap-1.5 font-semibold', trade.side === 'long' ? 'text-up' : 'text-down'].join(' ')}>
                {trade.side === 'long' ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
                {trade.side === 'long' ? t('td.long') : t('td.short')}
              </span>
              {trade.session && <span className="text-ink-200">{SESSION_LABELS[trade.session]}</span>}
              {account && <span className="text-ink-200">{account.name}</span>}
              {(() => {
                const plan = trade.planId ? plans.find((p) => p.id === trade.planId) : null
                if (!plan) return null
                return (
                  <button
                    type="button"
                    onClick={() => navigate(`/app/plans/${plan.id}`)}
                    className="text-ink-200 underline decoration-[var(--color-border)] underline-offset-4 transition-colors hover:text-ink-50"
                  >
                    {plan.symbol ? `${plan.symbol} · ${plan.title}` : plan.title}
                  </button>
                )
              })()}
              {trade.status === 'skipped' && trade.skipReason && (
                <span className="text-ink-300">{t('td.skipReason')}: {optionLabel(trade.skipReason, lang)}</span>
              )}
            </div>
          </div>

          <div className="shrink-0 lg:text-right">
            {trade.status !== 'open' && (
              <div className={['mb-2 text-[11px] font-semibold uppercase tracking-[0.14em]', resultTextTone].join(' ')}>
                {resultLabel}
              </div>
            )}
            <div className={['font-mono text-[44px] font-semibold leading-none tracking-[-0.055em] tabular-nums sm:text-[54px]', pnlTone].join(' ')}>
              {pnl == null ? '—' : `${pnl > 0 ? '+' : pnl < 0 ? '−' : ''}${formatMoney(Math.abs(pnl), profile.currency)}`}
            </div>
            <div className="mt-3 flex items-center gap-4 font-mono text-[14px] tabular-nums text-ink-200 lg:justify-end">
              {pnlPct != null && (
                <span className={pnlTone}>{pnlPct > 0 ? '+' : pnlPct < 0 ? '−' : ''}{Math.abs(pnlPct).toFixed(2)}%</span>
              )}
              {rDisplay != null && <span>{rDisplay >= 0 ? '+' : '−'}{Math.abs(rDisplay).toFixed(2)}R</span>}
            </div>
          </div>
        </div>
      </header>

      <section className="grid grid-cols-2 border-b border-[var(--color-border)] sm:grid-cols-4 xl:grid-cols-7" aria-label={t('td.process')}>
        {stats.map((stat) => (
          <CanvasStat key={stat.label} label={stat.label} value={stat.value} tone={stat.tone} />
        ))}
      </section>

      <section className="mt-10" aria-labelledby="trade-chart-heading">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="trade-chart-heading" className="text-[20px] font-semibold tracking-[-0.025em] text-ink-50">{t('td.chart')}</h2>
            <p className="mt-1 text-[12.5px] text-ink-200">{t('td.chartOnDemand')}</p>
          </div>
          {chartOpen && (
            <button
              type="button"
              onClick={() => setChartFor(null)}
              className="text-[12px] font-medium text-ink-200 transition-colors hover:text-ink-50"
            >
              {t('td.hideChart')}
            </button>
          )}
        </div>

        {chartOpen ? (
          <div className="mt-5 overflow-hidden rounded-2xl border border-[rgb(var(--overlay)/0.11)] bg-[rgb(var(--overlay)/0.02)] shadow-[0_24px_70px_-42px_rgba(0,0,0,0.85)]">
            <div className="p-3 sm:p-4">
              <TradeChart
                trade={trade}
                timezone={profile.timezone}
                heightClass="h-[420px] sm:h-[520px] lg:h-[620px]"
                bare
              />
            </div>
          </div>
        ) : (
          <div className="mt-5 overflow-hidden rounded-2xl border border-[rgb(var(--overlay)/0.10)] bg-[rgb(var(--overlay)/0.02)] transition-colors hover:border-[rgb(var(--overlay)/0.17)] hover:bg-[rgb(var(--overlay)/0.03)]">
            <button
              type="button"
              onClick={() => setChartFor(trade.id)}
              className="group flex w-full items-center justify-between gap-6 px-5 py-6 text-left"
            >
              <span className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[rgb(var(--overlay)/0.10)] bg-[rgb(var(--overlay)/0.03)] text-ink-200 transition-colors group-hover:border-accent-dim/40 group-hover:bg-accent/[0.06] group-hover:text-ink-50">
                  <ChartNoAxesCombined size={19} strokeWidth={1.6} />
                </span>
                <span>
                  <span className="block text-[15px] font-semibold text-ink-50">{t('td.loadChart')}</span>
                  <span className="mt-1 block text-[12px] text-ink-200">{trade.symbol} · {fmtDate(trade.date, lang)}</span>
                </span>
              </span>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[rgb(var(--overlay)/0.08)] text-ink-200 transition-colors group-hover:border-[rgb(var(--overlay)/0.14)] group-hover:text-ink-50">
                <ChevronDown size={18} strokeWidth={1.8} />
              </span>
            </button>
          </div>
        )}
      </section>

      <div className="mt-12 grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_420px] xl:gap-16">
        <main className="min-w-0 space-y-10">
          {hasThesis && (
            <CanvasSection title={t('td.thesis')}>
              <dl className="divide-y divide-[var(--color-border)] border-y border-[var(--color-border)]">
                {thesisRows.map((row) => (
                  <div key={row.label} className="grid gap-1 py-4 sm:grid-cols-[170px_minmax(0,1fr)] sm:gap-6">
                    <dt className="text-[12px] font-medium text-ink-200">{row.label}</dt>
                    <dd className="text-[13.5px] leading-relaxed text-ink-100">{row.value}</dd>
                  </div>
                ))}
                {psych.setupNote?.trim() && (
                  <div className="grid gap-1 py-4 sm:grid-cols-[170px_minmax(0,1fr)] sm:gap-6">
                    <dt className="text-[12px] font-medium text-ink-200">{t('td.setupNotes')}</dt>
                    <dd className="whitespace-pre-wrap text-[13.5px] leading-relaxed text-ink-100">{psych.setupNote}</dd>
                  </div>
                )}
              </dl>
            </CanvasSection>
          )}

          <CanvasSection title={t('td.notes')}>
            <AutoTextarea
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              onBlur={() => {
                if (desc.trim() !== (trade.notes ?? '').trim()) safeUpdate({ notes: desc.trim() })
              }}
              placeholder={t('td.descriptionPlaceholder')}
              className="min-h-[9rem] w-full resize-none border-0 border-b border-[var(--color-border)] bg-transparent px-0 py-3 text-[14px] leading-relaxed text-ink-100 placeholder:text-ink-400 focus:border-[var(--color-ink-500)] focus:outline-none"
            />
          </CanvasSection>

          <CanvasSection
            title={`${t('td.screenshots')}${screenshots.length > 0 ? ` · ${screenshots.length}` : ''}`}
            action={(
              <button
                onClick={() => fileRef.current?.click()}
                disabled={isReadonlyDemo() || (uploading)}
                className="inline-flex items-center gap-2 text-[12.5px] font-medium text-ink-200 transition-colors hover:text-ink-50 disabled:opacity-50"
              >
                <ImagePlus size={14} /> {uploading ? t('td.uploading') : t('td.addScreenshot')}
              </button>
            )}
          >
            {screenshots.length === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-4 border-y border-[var(--color-border)] py-6">
                <p className="text-[13px] text-ink-200">{t('td.addScreenshotsPrompt')}</p>
                <button
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-2 text-[12.5px] font-semibold text-ink-50 transition-colors hover:text-ink-200" disabled={isReadonlyDemo()}
                >
                  <ImagePlus size={15} /> {t('td.addScreenshot')}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-x-6 gap-y-8 xl:grid-cols-2">
                {screenshots.map((shot, index) => (
                  <figure key={shot.id} className="min-w-0 border-b border-[var(--color-border)] pb-4">
                    <div className="mb-2 flex min-h-6 items-center gap-2 text-[11px] font-medium text-ink-200">
                      {shot.kind && <span>{CHART_KINDS.find((kind) => kind.id === shot.kind)?.label}</span>}
                      {shot.kind && shot.timeframe && <span>·</span>}
                      {shot.timeframe && <span className="font-mono uppercase">{shot.timeframe}</span>}
                    </div>
                    <div className="group relative overflow-hidden rounded-lg border border-[var(--color-border)]">
                      <button
                        type="button"
                        onClick={() => setLightbox(index)}
                        className="block w-full cursor-zoom-in"
                        aria-label={t('td.viewFullScreenshot')}
                      >
                        <StorageImage src={shot.url} alt={shot.caption || t('td.tradeScreenshot')} className="max-h-[420px] w-full object-contain" draggable={false} />
                      </button>
                      <button
                        onClick={() => setPendingDelete({ type: 'screenshot', id: shot.id })}
                        className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-md bg-black/70 text-white/90 opacity-0 transition-opacity hover:text-down group-hover:opacity-100"
                        aria-label={t('td.removeScreenshot')} disabled={isReadonlyDemo()}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                    <AutoTextarea
                      defaultValue={shot.caption}
                      onBlur={(e) => {
                        const caption = e.target.value
                        if (caption !== shot.caption) safeUpdate({ screenshots: screenshots.map((item) => item.id === shot.id ? { ...item, caption } : item) })
                      }}
                      placeholder={t('td.captionPlaceholder')}
                      className="mt-2 min-h-10 w-full resize-none border-0 bg-transparent px-0 py-2 text-[12.5px] text-ink-100 placeholder:text-ink-400 focus:outline-none"
                    />
                  </figure>
                ))}
              </div>
            )}
          </CanvasSection>
        </main>

        <aside className="border-t border-[var(--color-border)] pt-7 lg:sticky lg:top-6 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0" aria-labelledby="trade-review-heading">
          <div className="flex items-center justify-between gap-3">
            <h2 id="trade-review-heading" className="text-[20px] font-semibold tracking-[-0.025em] text-ink-50">{t('td.performance')}</h2>
            {hasReview && (
              <button onClick={() => setEditing(true)} className="text-[12px] font-medium text-ink-200 transition-colors hover:text-ink-50" disabled={isReadonlyDemo()}>
                {t('common.edit')}
              </button>
            )}
          </div>

          {!hasReview ? (
            <div className="mt-5 border-y border-[var(--color-border)] py-6">
              <p className="text-[13px] font-medium text-ink-100">{t('td.noReview')}</p>
              <p className="mt-2 text-[12px] leading-relaxed text-ink-200">{t('td.noReviewHint')}</p>
              <button onClick={() => setEditing(true)} className="mt-4 text-[12.5px] font-semibold text-ink-50 transition-colors hover:text-ink-200" disabled={isReadonlyDemo()}>
                {t('common.edit')}
              </button>
            </div>
          ) : (
            <div className="mt-5 space-y-7">
              {insight && (
                <p className={[
                  'border-l-2 pl-4 text-[13px] leading-relaxed',
                  insight.tone === 'up' ? 'border-up text-up' : insight.tone === 'down' ? 'border-down text-down' : 'border-[var(--color-ink-500)] text-ink-100',
                ].join(' ')}>
                  {insight.text}
                </p>
              )}

              <div>
                <h3 className="text-[12px] font-semibold text-ink-50">{t('td.mistakes')}</h3>
                {mistakes.length > 0 ? (
                  <p className="mt-2 text-[12.5px] leading-relaxed text-down">{mistakes.map((mistake) => optionLabel(mistake, lang)).join(' · ')}</p>
                ) : (
                  <p className="mt-2 text-[12.5px] leading-relaxed text-up">{t('td.cleanExecution')}</p>
                )}
              </div>

              {hasProcess && (
                <dl className="border-y border-[var(--color-border)]">
                  {psych.quality && <ReviewLine label={t('td.quality')} value={psych.quality} />}
                  {psych.followedPlan && <ReviewLine label={t('td.followedPlan')} value={t(`td.plan.${psych.followedPlan}`)} tone={psych.followedPlan === 'yes' ? 'up' : psych.followedPlan === 'no' ? 'down' : undefined} />}
                  {psych.confidence != null && <ReviewLine label={t('td.confidence')} value={`${psych.confidence}/5`} />}
                  {psych.executionRating != null && <ReviewLine label={t('td.execution')} value={`${psych.executionRating}/5`} />}
                  {checklist.length > 0 && <ReviewLine label={t('td.rules')} value={`${checklist.length}/${checklistTotal}`} />}
                </dl>
              )}

              {mindsetBefore.length > 0 && (
                <div>
                  <h3 className="text-[12px] font-semibold text-ink-50">{t('td.mindsetBefore')}</h3>
                  <p className="mt-2 text-[12.5px] leading-relaxed text-ink-100">{mindsetBefore.map((item) => optionLabel(item, lang)).join(' · ')}</p>
                </div>
              )}
              {mindsetAfter.length > 0 && (
                <div>
                  <h3 className="text-[12px] font-semibold text-ink-50">{t('td.mindsetAfter')}</h3>
                  <p className="mt-2 text-[12.5px] leading-relaxed text-ink-100">{mindsetAfter.map((item) => optionLabel(item, lang)).join(' · ')}</p>
                </div>
              )}
              {psych.reviewNote?.trim() && (
                <div>
                  <h3 className="text-[12px] font-semibold text-ink-50">{t('td.lessons')}</h3>
                  <p className="mt-2 whitespace-pre-wrap text-[13px] leading-relaxed text-ink-100">{psych.reviewNote}</p>
                </div>
              )}
            </div>
          )}
        </aside>
      </div>

      <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => handlePickFiles(e.target.files)} readOnly={isReadonlyDemo()} />
      <AddTradeModal open={editing} onClose={() => setEditing(false)} editTrade={trade} />
      <ShareTradeModal open={sharing} onClose={() => setSharing(false)} trade={trade} capital={capital} currency={profile.currency} />
      <ImageLightbox shots={screenshots} index={lightbox} onClose={() => setLightbox(null)} />
      <ConfirmDialog
        open={!!pendingDelete}
        tone="danger"
        title={pendingDelete?.type === 'screenshot' ? t('td.removeScreenshot') : t('td.deleteTrade')}
        message={pendingDelete?.type === 'screenshot' ? t('td.removeScreenshotConfirm') : t('td.deleteConfirm')}
        confirmLabel={t('common.delete')}
        onConfirm={performDelete}
        onCancel={() => setPendingDelete(null)}
      />

      {saveError && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="fixed bottom-6 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-2.5 rounded-xl border border-down/40 bg-[var(--color-popover)] px-4 py-2.5 shadow-[0_18px_44px_-18px_rgba(0,0,0,0.6)]"
        >
          <AlertTriangle size={15} className="text-down" />
          <span className="text-[12.5px] text-ink-100">{t('td.saveFailed')}</span>
          <button onClick={() => setSaveError(false)} className="ml-1 text-[12px] font-medium text-ink-100 hover:text-ink-50">{t('common.dismiss')}</button>
        </motion.div>
      )}
    </motion.div>
  )
}

function CanvasSection({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 className="text-[20px] font-semibold tracking-[-0.025em] text-ink-50">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

function CanvasStat({ label, value, tone }: { label: string; value: ReactNode; tone?: string }) {
  return (
    <div className="min-w-0 border-l border-[var(--color-border)] px-4 py-5 first:border-l-0 sm:px-5">
      <div className="text-[11px] font-medium text-ink-200">{label}</div>
      <div className={['mt-1.5 truncate font-mono text-[15px] font-semibold tabular-nums', tone ?? 'text-ink-50'].join(' ')}>{value}</div>
    </div>
  )
}

function ReviewLine({ label, value, tone }: { label: string; value: string; tone?: 'up' | 'down' }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-[var(--color-border)] py-3.5 last:border-b-0">
      <dt className="text-[12px] text-ink-200">{label}</dt>
      <dd className={['font-mono text-[13px] font-semibold', tone === 'up' ? 'text-up' : tone === 'down' ? 'text-down' : 'text-ink-50'].join(' ')}>{value}</dd>
    </div>
  )
}


function Card({ className = '', children }: { className?: string; children: ReactNode }) {
  return (
    <div className={`rounded-2xl border border-[rgb(var(--overlay)/0.08)] bg-[rgb(var(--overlay)/0.02)] ${className}`}>
      {children}
    </div>
  )
}

function Eyebrow({ children }: { children: ReactNode }) {
  return <div className="text-[11px] font-medium uppercase tracking-[0.18em] text-ink-100">{children}</div>
}

function SubLabel({ children }: { children: ReactNode }) {
  return <div className="text-[10px] font-medium uppercase tracking-[0.16em] text-ink-100">{children}</div>
}

function Metric({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 bg-ink-900/40 px-3.5 py-3">
      <span className="text-[11px] text-ink-100">{label}</span>
      {children}
    </div>
  )
}

function QualityBadge({ grade }: { grade: string }) {
  const color = QUALITY_GRADES.find((g) => g.id === grade)?.color
  return (
    <span
      className="inline-flex h-6 min-w-[28px] items-center justify-center rounded-md px-1.5 text-[13px] font-semibold text-ink-950"
      style={{ background: color ?? '#525252' }}
    >
      {grade}
    </span>
  )
}

function MoodChips({ tags }: { tags: string[] }) {
  const { lang } = useT()
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {tags.map((m) => {
        const risk = RISK_MINDSET.has(m)
        return (
          <span
            key={m}
            className={[
              'rounded-md border px-2.5 py-1 text-[11.5px] font-medium',
              risk ? 'border-down/40 bg-down/10 text-down' : 'border-up/40 bg-up/10 text-up',
            ].join(' ')}
          >
            {optionLabel(m, lang)}
          </span>
        )
      })}
    </div>
  )
}
