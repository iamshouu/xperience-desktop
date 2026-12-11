import { useMemo, useState } from 'react'
import { isReadonlyDemo } from '../../lib/demoSession'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight, Check, FileText, ListChecks, Loader2, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import AnalysisPeriodPicker from '../../components/analytics/AnalysisPeriodPicker'
import ConfirmDialog from '../../components/ConfirmDialog'
import QuickMenu from '../../components/QuickMenu'
import { useAnalyses } from '../../hooks/useAnalyses'
import { useAnalyticsScope } from '../../hooks/useAnalyticsScope'
import { useT } from '../../hooks/useT'
import {
  computePeriodStats,
  currentPeriodKey,
  newAnalysis,
  periodLabel,
  rangeForPeriod,
  recentPeriods,
  realizedTradeDate,
  type AnalysisType,
} from '../../lib/analysisReview'
import { localeOf, type Lang } from '../../lib/i18n'
import { formatMoney, type Currency } from '../../lib/profile'
import {
  DETAILED_REVIEW_STEPS,
  firstIncompleteWorkspaceStep,
  localized,
  migrateCompactDraft,
  workspaceProgress,
  workspaceStepsFor,
} from '../../lib/tradeReview'

type AnalyticsCopy = {
  eyebrow: string
  title: string
  subtitle: string
  month: string
  quarter: string
  period: string
  facts: string
  closedTrades: string
  netResult: string
  expectancy: string
  planFollowed: string
  dataQuality: string
  qualityGood: string
  qualityLimited: string
  qualityEmpty: string
  lowSample: string
  noTradesTitle: string
  noTradesBody: string
  start: string
  continue: string
  openMemo: string
  completed: string
  draft: string
  currentStep: string
  savedRule: string
  archive: string
  all: string
  inProgress: string
  emptyArchive: string
  review: string
  updated: string
  conclusion: string
  open: string
  rename: string
  deleteTitle: string
  saveFailed: string
  dismiss: string
}

const COPY: Record<Lang, AnalyticsCopy> = {
  en: {
    eyebrow: 'Review workspace',
    title: 'Trading review',
    subtitle: 'Separate the outcome from the quality of your decisions, find one repeated pattern, and leave with one measurable rule.',
    month: 'Month', quarter: 'Quarter', period: 'Period', facts: 'Period facts',
    closedTrades: 'Closed trades', netResult: 'Net result', expectancy: 'Per trade', planFollowed: 'Plan followed',
    dataQuality: 'Data quality', qualityGood: 'Useful sample', qualityLimited: 'Preliminary sample', qualityEmpty: 'No sample',
    lowSample: 'Use this review to assess execution and behavior. The sample is still too small for strong strategy conclusions.',
    noTradesTitle: 'There are no closed trades in this period', noTradesBody: 'Choose another period to start a data-backed review.',
    start: 'Start review', continue: 'Continue review', openMemo: 'Open conclusions',
    completed: 'Completed', draft: 'In progress', currentStep: 'Current step', savedRule: 'Rule for the next period',
    archive: 'Review archive',
    all: 'All', inProgress: 'In progress', emptyArchive: 'Completed and in-progress reviews will appear here.',
    review: 'Review', updated: 'Updated', conclusion: 'Conclusion', open: 'Open', rename: 'Rename',
    deleteTitle: 'Delete this review?', saveFailed: 'Could not save the review. Check your connection and try again.', dismiss: 'Dismiss',
  },
  ru: {
    eyebrow: 'Методика разбора',
    title: 'Торговый разбор',
    subtitle: 'Отдели результат от качества решений, найди один повторяемый паттерн и зафиксируй одно измеримое правило.',
    month: 'Месяц', quarter: 'Квартал', period: 'Период', facts: 'Факты периода',
    closedTrades: 'Закрытые сделки', netResult: 'Итог', expectancy: 'На сделку', planFollowed: 'По плану',
    dataQuality: 'Качество данных', qualityGood: 'Рабочая выборка', qualityLimited: 'Предварительная выборка', qualityEmpty: 'Нет выборки',
    lowSample: 'Разбирай исполнение и поведение, но не делай сильных выводов о стратегии: выборка пока небольшая.',
    noTradesTitle: 'В этом периоде нет закрытых сделок', noTradesBody: 'Выбери другой период, чтобы начать разбор на основе фактов.',
    start: 'Начать разбор', continue: 'Продолжить разбор', openMemo: 'Открыть выводы',
    completed: 'Завершён', draft: 'В процессе', currentStep: 'Текущий шаг', savedRule: 'Правило на следующий период',
    archive: 'Архив разборов',
    all: 'Все', inProgress: 'В процессе', emptyArchive: 'Здесь появятся завершённые и незаконченные разборы.',
    review: 'Разбор', updated: 'Изменён', conclusion: 'Вывод', open: 'Открыть', rename: 'Переименовать',
    deleteTitle: 'Удалить этот разбор?', saveFailed: 'Не удалось сохранить разбор. Проверь соединение и попробуй ещё раз.', dismiss: 'Закрыть',
  },
  uk: {
    eyebrow: 'Методика розбору',
    title: 'Торговий розбір',
    subtitle: 'Відокрем результат від якості рішень, знайди один повторюваний патерн і зафіксуй одне вимірюване правило.',
    month: 'Місяць', quarter: 'Квартал', period: 'Період', facts: 'Факти періоду',
    closedTrades: 'Закриті угоди', netResult: 'Підсумок', expectancy: 'На угоду', planFollowed: 'За планом',
    dataQuality: 'Якість даних', qualityGood: 'Робоча вибірка', qualityLimited: 'Попередня вибірка', qualityEmpty: 'Немає вибірки',
    lowSample: 'Розбирай виконання й поведінку, але не роби сильних висновків про стратегію: вибірка поки невелика.',
    noTradesTitle: 'У цьому періоді немає закритих угод', noTradesBody: 'Обери інший період, щоб почати розбір на основі фактів.',
    start: 'Почати розбір', continue: 'Продовжити розбір', openMemo: 'Відкрити висновки',
    completed: 'Завершено', draft: 'У процесі', currentStep: 'Поточний крок', savedRule: 'Правило на наступний період',
    archive: 'Архів розборів',
    all: 'Усі', inProgress: 'У процесі', emptyArchive: 'Тут з’являться завершені й незакінчені розбори.',
    review: 'Розбір', updated: 'Змінено', conclusion: 'Висновок', open: 'Відкрити', rename: 'Перейменувати',
    deleteTitle: 'Видалити цей розбір?', saveFailed: 'Не вдалося зберегти розбір. Перевір з’єднання та спробуй ще раз.', dismiss: 'Закрити',
  },
}

function withUpdatedAt<T extends object>(patch: T): T & { updatedAt: number } {
  return { ...patch, updatedAt: Date.now() }
}

export default function AnalyticsSection() {
  const { t, lang } = useT()
  const c = COPY[lang]
  const navigate = useNavigate()
  const location = useLocation()
  const previewSearch = import.meta.env.DEV && new URLSearchParams(location.search).get('embed') === '1' ? location.search : ''
  const { trades, ctx, inWork, scoped, currency } = useAnalyticsScope()
  const { analyses, loaded, create, update, remove } = useAnalyses()

  const [type, setType] = useState<AnalysisType>('month')
  const [period, setPeriod] = useState(() => currentPeriodKey('month'))
  const [archiveFilter, setArchiveFilter] = useState<'all' | 'draft'>('all')
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [saveError, setSaveError] = useState(false)

  const periods = useMemo(() => recentPeriods(type, type === 'month' ? 12 : 8), [type])
  const range = useMemo(() => rangeForPeriod(type, period), [type, period])
  const stats = useMemo(() => computePeriodStats(trades, range, ctx), [trades, range, ctx])
  const selectedReview = analyses.find((analysis) => analysis.type === type && analysis.period === period) ?? null
  const selectedMigration = selectedReview ? migrateCompactDraft(selectedReview, lang) : null
  const selectedWorkspaceReview = selectedReview && selectedMigration
    ? { ...selectedReview, ...selectedMigration }
    : selectedReview
  const workspaceStats = selectedReview?.status === 'done' && selectedReview.snapshot
    ? { ...stats, ...selectedReview.snapshot.stats }
    : stats
  const workspaceCurrency = selectedReview?.status === 'done' && selectedReview.snapshot
    ? selectedReview.snapshot.currency
    : currency
  const selectedSteps = selectedWorkspaceReview ? workspaceStepsFor(selectedWorkspaceReview) : []
  const selectedProgress = selectedWorkspaceReview ? workspaceProgress(selectedWorkspaceReview) : 0
  const selectedCursor = selectedWorkspaceReview
    ? Math.min(
        selectedWorkspaceReview.cursor ?? firstIncompleteWorkspaceStep(selectedSteps, selectedWorkspaceReview.answers ?? {}),
        Math.max(selectedSteps.length - 1, 0),
      )
    : 0
  const reviewQuestionCount = selectedReview ? selectedSteps.length : DETAILED_REVIEW_STEPS.length

  const periodAccounts = useMemo(() => {
    if (!scoped) return []
    const ids = new Set(
      trades
        .filter((trade) => {
          const date = realizedTradeDate(trade)
          return trade.status === 'closed' && trade.accountId && date >= range.from && date <= range.to
        })
        .map((trade) => trade.accountId as string),
    )
    return inWork.filter((account) => ids.has(account.id))
  }, [inWork, range, scoped, trades])

  const archiveRows = useMemo(() => {
    return analyses
      .filter((analysis) => archiveFilter === 'all' || analysis.status === 'draft')
      .slice()
      .sort((a, b) => (b.updatedAt ?? b.createdAt) - (a.updatedAt ?? a.createdAt))
      .map((analysis) => {
        const liveStats = computePeriodStats(trades, rangeForPeriod(analysis.type, analysis.period), ctx)
        const migration = migrateCompactDraft(analysis, lang)
        const workspaceAnalysis = migration ? { ...analysis, ...migration } : analysis
        return {
          analysis,
          progress: workspaceProgress(workspaceAnalysis),
          stats: analysis.status === 'done' && analysis.snapshot
            ? { ...liveStats, ...analysis.snapshot.stats }
            : liveStats,
          currency: analysis.status === 'done' && analysis.snapshot ? analysis.snapshot.currency : currency,
        }
      })
  }, [analyses, archiveFilter, ctx, currency, lang, trades])

  const quality = workspaceStats.count === 0 ? c.qualityEmpty : workspaceStats.count < 10 ? c.qualityLimited : c.qualityGood
  const fmtSigned = (value: number, valueCurrency: Currency = currency) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${formatMoney(Math.abs(value), valueCurrency)}`
  const fmtR = (value: number) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value).toFixed(2)}R`
  const fmtDate = (value: number) => new Intl.DateTimeFormat(localeOf(lang), { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value))

  const switchType = (next: AnalysisType) => {
    setType(next)
    setPeriod(currentPeriodKey(next))
  }

  const openOrCreateReview = async () => {
    if (selectedReview) {
      void navigate(`/app/analytics/${selectedReview.id}${previewSearch}`)
      return
    }
    if (stats.count === 0) return
    const analysis = newAnalysis(type, period)
    try {
      await create(analysis)
    } catch {
      setSaveError(true)
      return
    }
    void navigate(`/app/analytics/${analysis.id}${previewSearch}`)
  }

  const commitRename = (id: string) => {
    const value = renameValue.trim()
    void update(id, withUpdatedAt({ title: value })).catch(() => setSaveError(true))
    setRenamingId(null)
  }

  const startRename = (id: string, value: string) => {
    setRenameValue(value)
    setRenamingId(id)
  }

  const doDelete = () => {
    if (confirmDeleteId) remove(confirmDeleteId)
    setConfirmDeleteId(null)
  }

  const primaryLabel = selectedReview
    ? selectedReview.status === 'done' ? c.openMemo : c.continue
    : c.start

  return (
    <div className="w-full max-w-none pb-24 pt-16">
      <motion.header
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="max-w-[760px]"
      >
        <div>
          <h1 className="text-[32px] font-semibold leading-[0.96] tracking-[-0.04em] text-ink-50 sm:text-[38px] lg:text-[42px]">{c.title}</h1>
          <p className="mt-4 max-w-[680px] text-[14px] leading-6 text-ink-100 sm:text-[15px]">{c.subtitle}</p>
        </div>
      </motion.header>

      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
        className="mt-10 border-y border-[rgb(var(--overlay)/0.1)] py-6 sm:py-8"
        aria-labelledby="selected-review-heading"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="xp-segmented flex rounded-lg border border-[rgb(var(--overlay)/0.1)] p-1" aria-label={c.period}>
              {(['month', 'quarter'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={type === value}
                  onClick={() => switchType(value)}
                  className={[
                    'min-h-11 rounded-md px-3.5 text-[12px] font-medium transition-colors',
                    type === value ? 'bg-ink-50 text-ink-950' : 'text-ink-100 hover:bg-[rgb(var(--overlay)/0.05)] hover:text-ink-50',
                  ].join(' ')}
                >
                  {value === 'month' ? c.month : c.quarter}
                </button>
              ))}
            </div>
            <AnalysisPeriodPicker
              key={type}
              type={type}
              value={period}
              periods={periods}
              lang={lang}
              periodLabel={c.period}
              typeLabel={type === 'month' ? c.month : c.quarter}
              getLabel={(value) => periodLabel(type, value, lang)}
              onChange={setPeriod}
            />
          </div>

          <div className="flex items-center gap-2 text-[11px] text-ink-100">
            <span className={['h-1.5 w-1.5 rounded-full', workspaceStats.count >= 10 ? 'bg-up' : workspaceStats.count > 0 ? 'bg-accent' : 'bg-ink-400'].join(' ')} />
            <span>{c.dataQuality}: <span className="text-ink-50">{quality}</span></span>
          </div>
        </div>

        <div className="mt-7 grid gap-8 lg:grid-cols-[minmax(0,1fr)_260px] lg:items-end">
          <div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <h2 id="selected-review-heading" className="text-[26px] font-semibold tracking-[-0.025em] text-ink-50 sm:text-[31px]">
                {periodLabel(type, period, lang)}
              </h2>
              {selectedReview && (
                <span className={[
                  'inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em]',
                  selectedReview.status === 'done' ? 'text-up' : 'text-accent',
                ].join(' ')}>
                  {selectedReview.status === 'done' && <Check size={12} />}
                  {selectedReview.status === 'done' ? c.completed : c.draft}
                </span>
              )}
            </div>
            {periodAccounts.length > 0 && (
              <div className="mt-2 truncate text-[15px] font-semibold tracking-[-0.01em] text-ink-50">
                {periodAccounts.map((account) => account.name).join(' · ')}
              </div>
            )}

            {workspaceStats.count > 0 ? (
              <dl className="mt-7 grid grid-cols-2 gap-x-5 gap-y-5 sm:grid-cols-4 sm:divide-x sm:divide-[rgb(var(--overlay)/0.08)]">
                <Fact label={c.closedTrades} value={String(workspaceStats.count)} />
                <Fact label={c.netResult} value={fmtSigned(workspaceStats.netPnl, workspaceCurrency)} tone={workspaceStats.netPnl} divided />
                <Fact label={c.expectancy} value={fmtR(workspaceStats.expectancyR)} tone={workspaceStats.expectancyR} divided />
                <Fact label={c.planFollowed} value={workspaceStats.followedPlanPct == null ? '—' : `${Math.round(workspaceStats.followedPlanPct)}%`} divided />
              </dl>
            ) : (
              <div className="mt-7 border-l-2 border-[rgb(var(--overlay)/0.18)] pl-4">
                <div className="text-[14px] font-medium text-ink-50">{c.noTradesTitle}</div>
                <p className="mt-1 text-[12.5px] leading-5 text-ink-100">{c.noTradesBody}</p>
              </div>
            )}

            {workspaceStats.count > 0 && workspaceStats.count < 10 && (
              <p className="mt-5 max-w-[700px] text-[11.5px] leading-5 text-ink-100">{c.lowSample}</p>
            )}

            {selectedReview?.status === 'draft' && selectedSteps[selectedCursor] && (
              <div className="mt-6 flex flex-wrap items-baseline gap-x-3 gap-y-1.5">
                <span className="text-[14px] font-medium text-ink-100">{c.currentStep}</span>
                <span className="text-[18px] font-semibold tabular-nums tracking-[-0.02em] text-ink-50">{selectedCursor + 1}/{selectedSteps.length}</span>
                <span aria-hidden="true" className="text-[15px] text-ink-300">·</span>
                <span className="text-[17px] font-semibold tracking-[-0.015em] text-ink-50">{localized(selectedSteps[selectedCursor].title, lang)}</span>
                <span className="font-mono text-[16px] font-semibold tabular-nums text-ink-50">{Math.round(selectedProgress * 100)}%</span>
              </div>
            )}

            {selectedReview?.status === 'done' && selectedReview.answers['v2.rule.text'] && (
              <div className="mt-6 max-w-[760px] border-l-2 border-accent/55 pl-4">
                <div className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-accent">{c.savedRule}</div>
                <p className="mt-1.5 line-clamp-2 text-[13px] leading-5 text-ink-50">{selectedReview.answers['v2.rule.text']}</p>
              </div>
            )}
          </div>

          <div className="lg:text-right">
            <div className="mb-3 inline-flex items-center gap-1.5 text-[12px] font-medium text-ink-100 lg:justify-end">
              <ListChecks size={14} /> {reviewQuestionCount} {lang === 'en' ? 'questions' : lang === 'uk' ? 'питань' : 'вопросов'}
            </div>
            <button
              type="button"
              onClick={openOrCreateReview}
              disabled={!selectedReview && (isReadonlyDemo() || stats.count === 0)}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-ink-50 px-5 text-[12.5px] font-semibold text-ink-950 transition-colors hover:bg-white disabled:cursor-not-allowed disabled:bg-[rgb(var(--overlay)/0.08)] disabled:text-ink-100"
            >
              {!selectedReview && <Plus size={15} />}
              {primaryLabel}
              {selectedReview && <ArrowRight size={14} />}
            </button>
          </div>
        </div>
      </motion.section>

      <section className="mt-12" aria-labelledby="archive-heading">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <FileText size={14} className="text-ink-100" />
              <h2 id="archive-heading" className="text-[18px] font-semibold tracking-tight text-ink-50">{c.archive}</h2>
            </div>
          </div>
          <div className="xp-segmented flex rounded-lg border border-[rgb(var(--overlay)/0.09)] p-1">
            {([['all', c.all], ['draft', c.inProgress]] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={archiveFilter === value}
                onClick={() => setArchiveFilter(value)}
                className={[
                  'min-h-11 rounded-md px-3 text-[11.5px] font-medium transition-colors',
                  archiveFilter === value ? 'bg-[rgb(var(--overlay)/0.09)] text-ink-50' : 'text-ink-100 hover:text-ink-50',
                ].join(' ')}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {!loaded ? (
          <div className="flex justify-center border-b border-t border-[rgb(var(--overlay)/0.08)] py-14 text-ink-100">
            <Loader2 size={18} className="animate-spin" />
          </div>
        ) : archiveRows.length === 0 ? (
          <div className="mt-5 border-b border-t border-[rgb(var(--overlay)/0.08)] py-12 text-center text-[12.5px] text-ink-100">{c.emptyArchive}</div>
        ) : (
          <div className="mt-5 border-t border-[rgb(var(--overlay)/0.09)]">
            {archiveRows.map(({ analysis, progress, stats: rowStats, currency: rowCurrency }, index) => {
              const renaming = renamingId === analysis.id
              const rule = analysis.answers?.['v2.rule.text'] || analysis.answers?.['imp.focus'] || analysis.answers?.['con.changes'] || ''
              const label = analysis.title?.trim() || periodLabel(analysis.type, analysis.period, lang)
              return (
                <motion.div
                  key={analysis.id}
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22, delay: Math.min(index * 0.025, 0.18) }}
                  className="group grid gap-5 border-b border-[rgb(var(--overlay)/0.09)] py-6 sm:grid-cols-[minmax(190px,1fr)_150px_minmax(200px,1.2fr)_auto] sm:items-center"
                >
                  <div className="min-w-0">
                    {renaming ? (
                      <input
                        autoFocus
                        aria-label={c.rename}
                        value={renameValue}
                        onChange={(event) => setRenameValue(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') commitRename(analysis.id)
                          if (event.key === 'Escape') setRenamingId(null)
                        }}
                        onBlur={() => commitRename(analysis.id)}
                        className="w-full border-b border-accent/60 bg-transparent pb-1 text-[17px] font-semibold text-ink-50 outline-none"
                      />
                    ) : (
                      <button type="button" onClick={() => navigate(`/app/analytics/${analysis.id}${previewSearch}`)} className="block max-w-full text-left">
                        <div className="truncate text-[17px] font-semibold tracking-[-0.015em] text-ink-50">{label}</div>
                        <div className="mt-1 text-[13px] font-medium text-ink-100">{analysis.type === 'month' ? c.month : c.quarter}</div>
                      </button>
                    )}
                  </div>

                  <div>
                    <div className="font-mono text-[18px] font-semibold tabular-nums tracking-[-0.025em]" style={{ color: rowStats.netPnl > 0 ? 'var(--color-up)' : rowStats.netPnl < 0 ? 'var(--color-down)' : 'var(--color-ink-50)' }}>
                      {rowStats.count > 0 ? fmtSigned(rowStats.netPnl, rowCurrency) : '—'}
                    </div>
                    <div className="mt-1 text-[13px] font-medium text-ink-100">{rowStats.count} · {c.closedTrades.toLowerCase()}</div>
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-3 text-[13px] font-semibold">
                      <span className={analysis.status === 'done' ? 'text-up' : 'text-accent'}>{analysis.status === 'done' ? c.completed : c.draft}</span>
                      <span className="font-mono text-[14px] font-semibold tabular-nums text-ink-50">{Math.round(progress * 100)}%</span>
                    </div>
                    <p className="mt-1.5 truncate text-[13px] font-medium text-ink-100">{rule || `${c.updated}: ${fmtDate(analysis.updatedAt ?? analysis.createdAt)}`}</p>
                  </div>

                  <div className="flex items-center justify-between gap-2 sm:justify-end">
                    <button
                      type="button"
                      onClick={() => navigate(`/app/analytics/${analysis.id}${previewSearch}`)}
                      className="inline-flex min-h-11 items-center gap-2 text-[13.5px] font-semibold text-ink-100 transition-colors hover:text-ink-50"
                    >
                      {c.open} <ArrowRight size={13} />
                    </button>
                    <QuickMenu<'rename' | 'delete'>
                      triggerLabel={`${c.review}: ${label}`}
                      trigger={<span className="flex h-11 w-11 items-center justify-center rounded-lg text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.06)] hover:text-ink-50"><MoreHorizontal size={15} /></span>}
                      current={null}
                      align="right"
                      width={160}
                      options={[
                        { value: 'rename', label: <span className="flex items-center gap-2 text-ink-100"><Pencil size={13} /> {c.rename}</span> },
                        { value: 'delete', label: <span className="flex items-center gap-2 text-down"><Trash2 size={13} /> {t('common.delete')}</span> },
                      ]}
                      onSelect={(value) => value === 'rename' ? startRename(analysis.id, analysis.title ?? '') : setConfirmDeleteId(analysis.id)}
                    />
                  </div>
                </motion.div>
              )
            })}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={confirmDeleteId !== null}
        tone="danger"
        title={c.deleteTitle}
        confirmLabel={t('common.delete')}
        onConfirm={doDelete}
        onCancel={() => setConfirmDeleteId(null)}
      />

      <AnimatePresence>
        {saveError && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            role="alert"
            className="fixed bottom-24 left-1/2 z-[70] flex w-[min(520px,calc(100vw-32px))] -translate-x-1/2 items-center gap-3 rounded-xl border border-down/35 bg-[var(--color-popover)] px-4 py-3 shadow-[0_22px_60px_-24px_rgba(0,0,0,0.8)]"
          >
            <span className="text-[12.5px] leading-5 text-ink-50">{c.saveFailed}</span>
            <button type="button" onClick={() => setSaveError(false)} className="ml-auto text-[11.5px] font-medium text-ink-100 hover:text-ink-50">{c.dismiss}</button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function Fact({ label, value, tone, divided = false }: { label: string; value: string; tone?: number; divided?: boolean }) {
  return (
    <div className={divided ? 'sm:pl-5' : ''}>
      <dt className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-ink-100">{label}</dt>
      <dd
        className="mt-2 font-mono text-[18px] font-semibold tabular-nums text-ink-50"
        style={tone == null ? undefined : { color: tone > 0 ? 'var(--color-up)' : tone < 0 ? 'var(--color-down)' : 'var(--color-ink-50)' }}
      >
        {value}
      </dd>
    </div>
  )
}
