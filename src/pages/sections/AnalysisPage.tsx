import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { AlertTriangle, ArrowLeft, ArrowRight, Check, ChevronDown, ChevronUp, Clipboard, Loader2, Pencil, Trash2 } from 'lucide-react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import ConfirmDialog from '../../components/ConfirmDialog'
import { PanelMark } from '../../components/SectionEyebrow'
import { useAnalyses } from '../../hooks/useAnalyses'
import { useAnalyticsScope } from '../../hooks/useAnalyticsScope'
import { useT } from '../../hooks/useT'
import {
  computeBaseline,
  computePeriodStats,
  calculateRiskRewardScenario,
  metricDisplay,
  periodLabel,
  rangeForPeriod,
  realizedTradeDate,
  type Analysis,
} from '../../lib/analysisReview'
import type { Lang } from '../../lib/i18n'
import { formatMoney, type Currency } from '../../lib/profile'
import { realizedR, type ComputedTrade } from '../../lib/trades'
import {
  answerDisplay,
  firstIncompleteWorkspaceStep,
  localized,
  migrateCompactDraft,
  workspaceProgress,
  workspaceStepComplete,
  workspaceStepsFor,
  type ReviewField,
  type ReviewWorkspaceStep,
} from '../../lib/tradeReview'

type ReviewCopy = {
  back: string
  eyebrow: string
  legacy: string
  step: string
  of: string
  progress: string
  saving: string
  saved: string
  saveError: string
  facts: string
  factsHint: string
  sample: string
  sampleLimited: string
  periodValue: string
  usualValue: string
  relatedTrades: string
  strongest: string
  weakest: string
  noEvidence: string
  answerRequired: string
  optional: string
  previous: string
  continue: string
  skip: string
  finish: string
  deleteTitle: string
  memoEyebrow: string
  memoTitle: string
  memoBody: string
  result: string
  expectancy: string
  winRate: string
  decision: string
  rule: string
  measure: string
  edit: string
  copy: string
  copied: string
  noAnswers: string
  dismiss: string
  retry: string
}

const COPY: Record<Lang, ReviewCopy> = {
  en: {
    back: 'Analytics', eyebrow: 'Trade review', legacy: 'Previous review format', step: 'Step', of: 'of', progress: 'Progress',
    saving: 'Saving…', saved: 'Saved', saveError: 'Could not save. Check your connection and try again.',
    facts: 'Facts for this question', factsHint: 'Compare this period with your usual results and use the numbers in your answer.', sample: 'Closed trades in this period',
    sampleLimited: 'There are not many trades yet. Assess execution and behavior, but confirm strategy conclusions with a larger sample.',
    periodValue: 'This period', usualValue: 'Typical period', relatedTrades: 'Trades to inspect', strongest: 'Strongest', weakest: 'Weakest', noEvidence: 'No closed trades for this period.',
    answerRequired: 'Give a specific answer to continue.', optional: 'This step is optional.', previous: 'Back', continue: 'Continue', skip: 'Skip', finish: 'Finish review',
    deleteTitle: 'Delete this review?', memoEyebrow: 'Decision memo', memoTitle: 'Review conclusions',
    memoBody: 'A concise record of what happened, why it happened and what changes next.', result: 'Period result', expectancy: 'Expectancy', winRate: 'Win rate', decision: 'Decision', rule: 'Rule for the next period', measure: 'Success check',
    edit: 'Edit review', copy: 'Copy conclusions', copied: 'Copied', noAnswers: 'No answers were saved in this review.', dismiss: 'Dismiss', retry: 'Retry',
  },
  ru: {
    back: 'Аналитика', eyebrow: 'Торговый разбор', legacy: 'Предыдущий формат разбора', step: 'Шаг', of: 'из', progress: 'Прогресс',
    saving: 'Сохранение…', saved: 'Сохранено', saveError: 'Не удалось сохранить. Проверь соединение и попробуй ещё раз.',
    facts: 'Факты к вопросу', factsHint: 'Сравни текущий период с обычными результатами и используй цифры в своём ответе.', sample: 'Закрытые сделки за период',
    sampleLimited: 'Сделок пока мало. Оценивай исполнение и поведение, а выводы о стратегии подтверди на большей выборке.',
    periodValue: 'Этот период', usualValue: 'Обычно за период', relatedTrades: 'Сделки для проверки', strongest: 'Сильнейшая', weakest: 'Слабейшая', noEvidence: 'За этот период нет закрытых сделок.',
    answerRequired: 'Сформулируй конкретный ответ, чтобы продолжить.', optional: 'Этот шаг можно пропустить.', previous: 'Назад', continue: 'Продолжить', skip: 'Пропустить', finish: 'Завершить разбор',
    deleteTitle: 'Удалить этот разбор?', memoEyebrow: 'Итог разбора', memoTitle: 'Выводы разбора',
    memoBody: 'Короткая запись о том, что произошло, почему и что изменится дальше.', result: 'Итог периода', expectancy: 'Ожидание на сделку', winRate: 'Доля прибыльных', decision: 'Решение', rule: 'Правило на следующий период', measure: 'Проверка результата',
    edit: 'Редактировать разбор', copy: 'Скопировать выводы', copied: 'Скопировано', noAnswers: 'В этом разборе нет сохранённых ответов.', dismiss: 'Закрыть', retry: 'Повторить',
  },
  uk: {
    back: 'Аналітика', eyebrow: 'Торговий розбір', legacy: 'Попередній формат розбору', step: 'Крок', of: 'з', progress: 'Прогрес',
    saving: 'Збереження…', saved: 'Збережено', saveError: 'Не вдалося зберегти. Перевір з’єднання та спробуй ще раз.',
    facts: 'Факти до запитання', factsHint: 'Порівняй поточний період зі звичайними результатами та використай цифри у своїй відповіді.', sample: 'Закриті угоди за період',
    sampleLimited: 'Угод поки мало. Оцінюй виконання й поведінку, а висновки про стратегію підтвердь на більшій вибірці.',
    periodValue: 'Цей період', usualValue: 'Зазвичай за період', relatedTrades: 'Угоди для перевірки', strongest: 'Найсильніша', weakest: 'Найслабша', noEvidence: 'За цей період немає закритих угод.',
    answerRequired: 'Сформулюй конкретну відповідь, щоб продовжити.', optional: 'Цей крок можна пропустити.', previous: 'Назад', continue: 'Продовжити', skip: 'Пропустити', finish: 'Завершити розбір',
    deleteTitle: 'Видалити цей розбір?', memoEyebrow: 'Підсумок розбору', memoTitle: 'Висновки розбору',
    memoBody: 'Короткий запис про те, що сталося, чому і що зміниться далі.', result: 'Підсумок періоду', expectancy: 'Очікування на угоду', winRate: 'Частка прибуткових', decision: 'Рішення', rule: 'Правило на наступний період', measure: 'Перевірка результату',
    edit: 'Редагувати розбір', copy: 'Скопіювати висновки', copied: 'Скопійовано', noAnswers: 'У цьому розборі немає збережених відповідей.', dismiss: 'Закрити', retry: 'Повторити',
  },
}

const RR_CALCULATOR_COPY = {
  en: {
    title: 'Win rate and R/R calculator',
    body: 'Change the values to see which combinations preserve a positive trading edge.',
    winRate: 'Win rate', reward: 'Average win', assumption: 'Average loss is fixed at −1R',
    profitFactor: 'Profit Factor', expectancy: 'Expectancy', breakEven: 'Minimum win rate', requiredReward: 'Minimum R/R',
    increase: 'Increase', decrease: 'Decrease',
    note: 'Theoretical scenario before fees and break-even trades.',
  },
  ru: {
    title: 'Калькулятор винрейта и R/R',
    body: 'Измени значения и проверь, при какой комбинации торговля сохраняет положительное ожидание.',
    winRate: 'Винрейт', reward: 'Средний выигрыш', assumption: 'Средний убыток зафиксирован на −1R',
    profitFactor: 'Профит-фактор', expectancy: 'Ожидание', breakEven: 'Минимальный винрейт', requiredReward: 'Минимальный R/R',
    increase: 'Увеличить', decrease: 'Уменьшить',
    note: 'Теоретический сценарий без учёта комиссий и безубыточных сделок.',
  },
  uk: {
    title: 'Калькулятор вінрейту та R/R',
    body: 'Змінюй значення та перевіряй, за якої комбінації торгівля зберігає позитивне очікування.',
    winRate: 'Вінрейт', reward: 'Середній виграш', assumption: 'Середній збиток зафіксовано на −1R',
    profitFactor: 'Профіт-фактор', expectancy: 'Очікування', breakEven: 'Мінімальний вінрейт', requiredReward: 'Мінімальний R/R',
    increase: 'Збільшити', decrease: 'Зменшити',
    note: 'Теоретичний сценарій без урахування комісій та беззбиткових угод.',
  },
} satisfies Record<Lang, Record<string, string>>

type SaveState = 'idle' | 'saving' | 'saved' | 'error'

function withUpdatedAt<T extends object>(patch: T): T & { updatedAt: number } {
  return { ...patch, updatedAt: Date.now() }
}

function captureSnapshot(
  stats: ReturnType<typeof computePeriodStats>,
  currency: Currency,
): NonNullable<Analysis['snapshot']> {
  return {
    capturedAt: Date.now(),
    currency,
    stats: {
      count: stats.count,
      netPnl: stats.netPnl,
      expectancyR: stats.expectancyR,
      winRate: stats.winRate,
      followedPlanPct: stats.followedPlanPct,
    },
  }
}

export default function AnalysisPage() {
  const { analysisId } = useParams<{ analysisId: string }>()
  const navigate = useNavigate()
  const { t, lang } = useT()
  const c = COPY[lang]
  const reduceMotion = useReducedMotion()
  const { analyses, loaded, update, remove } = useAnalyses()
  const { trades, ctx, currency } = useAnalyticsScope()
  const analysis = analyses.find((item) => item.id === analysisId)

  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [cursor, setCursor] = useState(0)
  const [maxReached, setMaxReached] = useState(0)
  const [saveState, setSaveState] = useState<SaveState>('idle')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [copied, setCopied] = useState(false)
  const seededFor = useRef<string | null>(null)
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const answersRef = useRef<Record<string, string>>({})
  const analysisIdRef = useRef<string | undefined>(undefined)
  const deletedRef = useRef(false)
  const dirtyRef = useRef(false)
  const failedPatchRef = useRef<Partial<Analysis> | null>(null)
  const saveRequestRef = useRef(0)
  const questionHeadingRef = useRef<HTMLHeadingElement>(null)

  const migration = useMemo(() => analysis ? migrateCompactDraft(analysis, lang) : null, [analysis, lang])
  const reviewAnalysis = useMemo(
    () => analysis && migration ? { ...analysis, ...migration } : analysis,
    [analysis, migration],
  )
  const steps = useMemo(() => reviewAnalysis ? workspaceStepsFor(reviewAnalysis) : [], [reviewAnalysis])

  useEffect(() => {
    if (!analysis || !migration) return
    void update(analysis.id, migration).catch(() => setSaveState('error'))
  }, [analysis, migration, update])

  useEffect(() => {
    if (!reviewAnalysis || seededFor.current === reviewAnalysis.id || steps.length === 0) return
    seededFor.current = reviewAnalysis.id
    analysisIdRef.current = reviewAnalysis.id
    const initialAnswers = reviewAnalysis.answers ?? {}
    const fallback = firstIncompleteWorkspaceStep(steps, initialAnswers)
    const nextCursor = Math.max(0, Math.min(reviewAnalysis.cursor ?? fallback, steps.length - 1))
    setAnswers(initialAnswers)
    answersRef.current = initialAnswers
    setCursor(nextCursor)
    setMaxReached(Math.max(nextCursor, fallback))
  }, [reviewAnalysis, steps])

  useEffect(() => () => {
    if (saveTimer.current) clearTimeout(saveTimer.current)
    if (analysisIdRef.current && !deletedRef.current && dirtyRef.current) {
      void update(analysisIdRef.current, { answers: answersRef.current, updatedAt: Date.now() })
    }
  }, [update])

  useEffect(() => {
    if (!seededFor.current) return
    const frame = window.requestAnimationFrame(() => {
      questionHeadingRef.current?.focus({ preventScroll: true })
      questionHeadingRef.current?.scrollIntoView({ block: 'start', behavior: reduceMotion ? 'auto' : 'smooth' })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [cursor, reduceMotion])

  const range = useMemo(() => analysis ? rangeForPeriod(analysis.type, analysis.period) : null, [analysis])
  const stats = useMemo(() => computePeriodStats(trades, range, ctx), [ctx, range, trades])
  const baseline = useMemo(
    () => analysis ? computeBaseline(trades, analysis.type, analysis.period, ctx) : null,
    [analysis, ctx, trades],
  )
  const periodTrades = useMemo(() => {
    if (!range) return []
    return trades
      .filter((trade) => {
        const date = realizedTradeDate(trade)
        return trade.status === 'closed' && date >= range.from && date <= range.to
      })
      .slice()
      .sort((a, b) => realizedR(b) - realizedR(a))
  }, [range, trades])

  if (!analysis) {
    if (!loaded) {
      return <div className="flex justify-center py-24 text-ink-100"><Loader2 size={18} className="animate-spin" /></div>
    }
    return <Navigate to="/app/analytics" replace />
  }

  if (steps.length === 0) return <Navigate to="/app/analytics" replace />

  const readOnly = analysis.status === 'done'
  const displayStats = readOnly && analysis.snapshot
    ? { ...stats, ...analysis.snapshot.stats }
    : stats
  const displayCurrency = readOnly && analysis.snapshot ? analysis.snapshot.currency : currency
  const step = steps[Math.min(cursor, steps.length - 1)]
  const stepDone = workspaceStepComplete(step, answers)
  const progress = workspaceProgress({ version: reviewAnalysis?.version, status: analysis.status, answers })
  const metricFacts = (step.metrics ?? []).map((metric) => metricDisplay(metric, stats, baseline, currency, lang))
  const evidenceCount = metricFacts.length + (step.id === 'source' ? Math.min(periodTrades.length, 2) : 0)
  const hasEvidence = evidenceCount > 0
  const groups = buildGroups(steps, answers)
  const currentGroup = groups.find((group) => cursor >= group.start && cursor <= group.end)
  const currentGroupIndex = Math.max(0, groups.findIndex((group) => group.id === currentGroup?.id))

  const savePatch = (patch: Partial<Analysis>) => {
    const request = ++saveRequestRef.current
    const stampedPatch = withUpdatedAt(patch)
    setSaveState('saving')
    return update(analysis.id, stampedPatch)
      .then(() => {
        if (patch.answers === answersRef.current) dirtyRef.current = false
        if (request === saveRequestRef.current) {
          failedPatchRef.current = null
          setSaveState('saved')
        }
      })
      .catch(() => {
        if (request === saveRequestRef.current) {
          failedPatchRef.current = patch
          setSaveState('error')
        }
      })
  }

  const persistAnswers = (next: Record<string, string>) => {
    answersRef.current = next
    dirtyRef.current = true
    setSaveState('saving')
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      saveTimer.current = null
      void savePatch({ answers: answersRef.current })
    }, 450)
  }

  const updateAnswer = (fieldId: string, value: string) => {
    if (readOnly) return
    const next = { ...answers, [fieldId]: value }
    setAnswers(next)
    persistAnswers(next)
  }

  const cancelPending = () => {
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = null
  }

  const stageForCursor = (nextCursor: number) => {
    const target = steps[nextCursor]
    if (target.legacyStageIndex != null) return target.legacyStageIndex
    return Math.max(0, buildGroups(steps, answers).findIndex((group) => nextCursor >= group.start && nextCursor <= group.end))
  }

  const goTo = (nextCursor: number) => {
    const safeCursor = Math.max(0, Math.min(nextCursor, steps.length - 1))
    if (safeCursor > maxReached) return
    cancelPending()
    setCursor(safeCursor)
    void savePatch({ answers, cursor: safeCursor, stage: stageForCursor(safeCursor) })
  }

  const advance = () => {
    if (!stepDone) return
    cancelPending()
    if (cursor >= steps.length - 1) {
      const snapshot = analysis.snapshot ?? captureSnapshot(stats, currency)
      void savePatch({ answers, cursor, stage: stageForCursor(cursor), status: 'done', snapshot })
      return
    }
    const nextCursor = cursor + 1
    setCursor(nextCursor)
    setMaxReached((value) => Math.max(value, nextCursor))
    void savePatch({ answers, cursor: nextCursor, stage: stageForCursor(nextCursor) })
  }

  const reopen = () => {
    const nextCursor = firstIncompleteWorkspaceStep(steps, answers)
    setCursor(nextCursor)
    setMaxReached(Math.max(maxReached, nextCursor))
    void savePatch({ status: 'draft', cursor: nextCursor, stage: stageForCursor(nextCursor) })
  }

  const deleteReview = () => {
    deletedRef.current = true
    dirtyRef.current = false
    cancelPending()
    remove(analysis.id)
    void navigate('/app/analytics')
  }

  const retrySave = () => {
    const patch = failedPatchRef.current ?? { answers: answersRef.current, cursor, stage: stageForCursor(cursor) }
    void savePatch(patch)
  }

  const copyMemo = async () => {
    try {
      await navigator.clipboard.writeText(buildMemoText(analysis, steps, answers, lang))
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopied(false)
    }
  }

  const fmtSigned = (value: number) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${formatMoney(Math.abs(value), displayCurrency)}`

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduceMotion ? { duration: 0 } : { duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="mx-auto mt-16 max-w-[1320px] pb-24"
    >
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => navigate('/app/analytics')}
          className="inline-flex min-h-11 items-center gap-2 text-[12px] font-medium text-ink-100 transition-colors hover:text-ink-50"
        >
          <ArrowLeft size={15} /> {c.back}
        </button>
        <div className="flex items-center gap-3">
          {!readOnly && <SaveIndicator state={saveState} copy={c} />}
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            aria-label={t('common.delete')}
            className="flex h-11 w-11 items-center justify-center rounded-lg text-ink-100 transition-colors hover:bg-down/10 hover:text-down"
          >
            <Trash2 size={15} />
          </button>
        </div>
      </div>

      <header className="mt-5 border-b border-[rgb(var(--overlay)/0.09)] pb-7">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            {(analysis.version == null || analysis.version === 1) && <span className="text-[9.5px] font-medium uppercase tracking-[0.14em] text-ink-100">{c.legacy}</span>}
            <h1 className="mt-2 text-[32px] font-semibold leading-[0.96] tracking-[-0.04em] text-ink-50 sm:text-[38px] lg:text-[42px]">
              {analysis.title?.trim() || periodLabel(analysis.type, analysis.period, lang)}
            </h1>
            {analysis.title?.trim() && <div className="mt-2 font-mono text-[11px] text-ink-100">{periodLabel(analysis.type, analysis.period, lang)}</div>}
          </div>
          {!readOnly && (
            <div className="min-w-[180px] sm:text-right">
              <div className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-ink-100">{c.progress}</div>
              <div className="mt-1 font-mono text-[14px] font-semibold text-ink-50">{Math.round(progress * 100)}%</div>
            </div>
          )}
        </div>
        {!readOnly && (
          <div className="mt-5 h-[2px] overflow-hidden bg-[rgb(var(--overlay)/0.08)]">
            <motion.div className="h-full bg-accent" animate={{ width: `${progress * 100}%` }} transition={{ duration: 0.3 }} />
          </div>
        )}
      </header>

      {readOnly ? (
        <ReviewMemo
          analysis={analysis}
          steps={steps}
          answers={answers}
          stats={displayStats}
          currency={displayCurrency}
          lang={lang}
          copy={c}
          copied={copied}
          onCopy={copyMemo}
          onReopen={reopen}
          fmtSigned={fmtSigned}
        />
      ) : (
        <div className={[
          'mt-9 grid gap-10 lg:gap-9 xl:gap-12',
          hasEvidence
            ? 'lg:grid-cols-[190px_minmax(0,650px)_minmax(270px,1fr)] xl:grid-cols-[210px_minmax(0,680px)_310px]'
            : 'lg:grid-cols-[190px_minmax(0,760px)] xl:grid-cols-[210px_minmax(0,800px)]',
        ].join(' ')}>
          <nav aria-label={c.progress} className="hidden lg:block">
            <ol className="sticky top-24 space-y-1">
              {groups.map((group, index) => {
                const active = group.id === currentGroup?.id
                const reachable = group.start <= maxReached
                return (
                  <li key={group.id}>
                    <button
                      type="button"
                      disabled={!reachable}
                      aria-current={active ? 'step' : undefined}
                      onClick={() => goTo(group.start)}
                      className={[
                        'group flex min-h-11 w-full items-center gap-3 rounded-lg px-2.5 text-left transition-colors',
                        active ? 'bg-[rgb(var(--overlay)/0.055)] text-ink-50' : reachable ? 'text-ink-100 hover:text-ink-50' : 'cursor-not-allowed text-ink-400',
                      ].join(' ')}
                    >
                      <span className={[
                        'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border font-mono text-[10px] font-semibold',
                        group.complete ? 'border-up/30 bg-up/12 text-up' : active ? 'border-accent/50 text-accent' : 'border-[rgb(var(--overlay)/0.12)]',
                      ].join(' ')}>
                        {group.complete ? <Check size={12} /> : index + 1}
                      </span>
                      <span className="text-[12px] font-medium leading-4">{localized(group.label, lang)}</span>
                    </button>
                  </li>
                )
              })}
            </ol>
          </nav>

          <section className="min-w-0" aria-labelledby="review-question">
            <div className="flex items-center justify-between gap-3">
              <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.13em] text-accent">
                {c.step} {cursor + 1} {c.of} {steps.length}
              </div>
              <div className="text-[10px] font-medium uppercase tracking-[0.12em] text-ink-100 lg:hidden">
                {currentGroupIndex + 1}/{groups.length} · {currentGroup ? localized(currentGroup.label, lang) : ''}
              </div>
            </div>
            <div className="mt-3 text-[12px] font-semibold uppercase tracking-[0.12em] text-ink-100">{localized(step.title, lang)}</div>
            <h2
              id="review-question"
              ref={questionHeadingRef}
              tabIndex={-1}
              className="mt-3 scroll-mt-24 text-[25px] font-semibold leading-[1.22] tracking-[-0.025em] text-ink-50 outline-none sm:text-[31px]"
            >
              {localized(step.question, lang)}
            </h2>
            {step.purpose && <p className="mt-4 max-w-[610px] text-[13px] leading-6 text-ink-100">{localized(step.purpose, lang)}</p>}

            {hasEvidence && <div className="mt-6 lg:hidden">
              <details className="border-y border-[rgb(var(--overlay)/0.09)] py-3.5">
                <summary className="cursor-pointer list-none text-[14px] font-semibold text-ink-50">
                  {c.facts} · {evidenceCount}
                </summary>
                <div className="pt-4">
                  <EvidenceContent copy={c} facts={metricFacts} count={stats.count} step={step} trades={periodTrades} />
                </div>
              </details>
            </div>}

            {step.id === 'legacy.perf.rr' && <RiskRewardCalculator stats={stats} lang={lang} />}

            <div className="mt-8 space-y-8">
              {step.fields.map((field) => (
                <ReviewInput
                  key={field.id}
                  field={field}
                  value={answers[field.id] ?? ''}
                  lang={lang}
                  describedBy="review-step-requirement"
                  onChange={(value) => updateAnswer(field.id, value)}
                />
              ))}
            </div>

            <div className="mt-10 border-t border-[rgb(var(--overlay)/0.09)] pt-4">
              <div id="review-step-requirement" className="mb-3 min-h-5 text-[11.5px] text-ink-100">
                {stepDone ? (step.optional ? c.optional : '') : c.answerRequired}
              </div>
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => goTo(cursor - 1)}
                  disabled={cursor === 0}
                  className="inline-flex min-h-11 items-center gap-2 px-1 text-[12px] font-medium text-ink-100 transition-colors hover:text-ink-50 disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <ArrowLeft size={14} /> {c.previous}
                </button>
                <button
                  type="button"
                  onClick={advance}
                  disabled={!stepDone}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-ink-50 px-5 text-[12.5px] font-semibold text-ink-950 transition-colors hover:bg-white disabled:cursor-not-allowed disabled:bg-[rgb(var(--overlay)/0.08)] disabled:text-ink-100"
                >
                  {step.optional && !step.fields.some((field) => (answers[field.id] ?? '').trim())
                    ? c.skip
                    : cursor === steps.length - 1 ? c.finish : c.continue}
                  {cursor === steps.length - 1 ? <Check size={14} /> : <ArrowRight size={14} />}
                </button>
              </div>
            </div>
          </section>

          {hasEvidence && <aside className="hidden lg:block" aria-label={c.facts}>
            <div className="sticky top-24 border-l border-[rgb(var(--overlay)/0.12)] pl-7">
              <h3 className="text-[17px] font-semibold tracking-[-0.015em] text-ink-50">{c.facts}</h3>
              <p className="mt-2.5 text-[13.5px] font-medium leading-[1.55] text-ink-100">{c.factsHint}</p>
              <div className="mt-6">
                <EvidenceContent copy={c} facts={metricFacts} count={stats.count} step={step} trades={periodTrades} />
              </div>
            </div>
          </aside>}
        </div>
      )}

      <ConfirmDialog
        open={confirmDelete}
        tone="danger"
        title={c.deleteTitle}
        confirmLabel={t('common.delete')}
        onConfirm={() => { setConfirmDelete(false); deleteReview() }}
        onCancel={() => setConfirmDelete(false)}
      />

      <AnimatePresence>
        {saveState === 'error' && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            role="alert"
            className="fixed bottom-24 left-1/2 z-[70] flex w-[min(540px,calc(100vw-32px))] -translate-x-1/2 items-center gap-3 rounded-xl border border-down/35 bg-[var(--color-popover)] px-4 py-3 shadow-[0_22px_60px_-24px_rgba(0,0,0,0.8)]"
          >
            <AlertTriangle size={15} className="shrink-0 text-down" />
            <span className="text-[12.5px] leading-5 text-ink-50">{c.saveError}</span>
            <div className="ml-auto flex items-center gap-3">
              <button type="button" onClick={retrySave} className="min-h-11 text-[11.5px] font-semibold text-ink-50 hover:text-white">{c.retry}</button>
              <button type="button" onClick={() => setSaveState('idle')} className="min-h-11 text-[11.5px] font-medium text-ink-100 hover:text-ink-50">{c.dismiss}</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

function SaveIndicator({ state, copy }: { state: SaveState; copy: ReviewCopy }) {
  if (state === 'idle') return null
  if (state === 'error') return <span className="text-[10.5px] text-down">{copy.saveError}</span>
  return (
    <span className="inline-flex items-center gap-1.5 text-[10.5px] text-ink-100" role={state === 'saved' ? 'status' : undefined}>
      {state === 'saved' && <Check size={11} className="text-up" />}
      {state === 'saving' ? copy.saving : copy.saved}
    </span>
  )
}

function ReviewInput({ field, value, lang, describedBy, onChange }: { field: ReviewField; value: string; lang: Lang; describedBy: string; onChange: (value: string) => void }) {
  const label = localized(field.label, lang)
  if (field.kind === 'choice') {
    return (
      <fieldset aria-required={!field.optional} aria-describedby={describedBy}>
        <legend className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-100">{label}</legend>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {field.options?.map((option) => {
            const selected = value === option.value
            return (
              <label
                key={option.value}
                className={[
                  'flex min-h-12 cursor-pointer items-center justify-between rounded-lg border px-3.5 text-left text-[13px] font-medium transition-colors focus-within:border-accent/70 focus-within:ring-2 focus-within:ring-accent/20',
                  selected ? 'border-accent/55 bg-accent/[0.07] text-ink-50' : 'border-[rgb(var(--overlay)/0.1)] text-ink-100 hover:border-[rgb(var(--overlay)/0.2)] hover:text-ink-50',
                ].join(' ')}
              >
                <input
                  type="radio"
                  name={field.id}
                  value={option.value}
                  checked={selected}
                  required={!field.optional}
                  onChange={() => onChange(option.value)}
                  className="sr-only"
                />
                {localized(option.label, lang)}
                <span className={['h-2 w-2 rounded-full border', selected ? 'border-accent bg-accent' : 'border-[rgb(var(--overlay)/0.25)]'].join(' ')} />
              </label>
            )
          })}
        </div>
      </fieldset>
    )
  }

  return (
    <label className="block">
      <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-100">{label}</span>
      <textarea
        value={value}
        required={!field.optional}
        aria-required={!field.optional}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.value)}
        placeholder={field.placeholder ? localized(field.placeholder, lang) : ''}
        className="mt-3 block min-h-[150px] w-full resize-y rounded-xl border border-[rgb(var(--overlay)/0.11)] bg-transparent px-4 py-3.5 text-[16px] leading-7 text-ink-50 outline-none placeholder:text-ink-100 focus:border-accent/55 sm:text-[14px] sm:leading-6"
      />
    </label>
  )
}

type MetricFact = ReturnType<typeof metricDisplay>

function RiskRewardCalculator({ stats, lang }: { stats: ReturnType<typeof computePeriodStats>; lang: Lang }) {
  const copy = RR_CALCULATOR_COPY[lang]
  const initialWinRate = Math.min(99, Math.max(1, Math.round(stats.winRate || 50)))
  const realizedRewardRatio = stats.avgLossR > 0 ? stats.avgWinR / stats.avgLossR : stats.avgWinR
  const initialReward = Math.min(5, Math.max(0.2, Number((realizedRewardRatio || 2).toFixed(1))))
  const [winRate, setWinRate] = useState(initialWinRate)
  const [rewardR, setRewardR] = useState(initialReward)
  const [winRateText, setWinRateText] = useState(String(initialWinRate))
  const [rewardText, setRewardText] = useState(String(initialReward))

  const updateWinRate = (value: number) => {
    const next = Math.min(99, Math.max(1, Math.round(value)))
    setWinRate(next)
    setWinRateText(String(next))
  }

  const updateReward = (value: number) => {
    const next = Math.min(5, Math.max(0.2, Number(value.toFixed(1))))
    setRewardR(next)
    setRewardText(String(next))
  }

  const commitWinRate = () => {
    const parsed = Number(winRateText.replace(',', '.'))
    updateWinRate(Number.isFinite(parsed) ? parsed : winRate)
  }

  const commitReward = () => {
    const parsed = Number(rewardText.replace(',', '.'))
    updateReward(Number.isFinite(parsed) ? parsed : rewardR)
  }

  const scenario = useMemo(() => calculateRiskRewardScenario(winRate, rewardR), [rewardR, winRate])
  const number = (value: number, digits = 2) => new Intl.NumberFormat(
    lang === 'ru' ? 'ru-RU' : lang === 'uk' ? 'uk-UA' : 'en-US',
    { minimumFractionDigits: digits, maximumFractionDigits: digits },
  ).format(value)
  const profitFactor = Number.isFinite(scenario.profitFactor) ? number(scenario.profitFactor) : '∞'
  const expectancy = `${scenario.expectancyR > 0 ? '+' : scenario.expectancyR < 0 ? '−' : ''}${number(Math.abs(scenario.expectancyR))}R`
  const expectancyTone = scenario.expectancyR > 0 ? 'var(--color-up)' : scenario.expectancyR < 0 ? 'var(--color-down)' : 'var(--color-ink-50)'
  const profitFactorTone = scenario.profitFactor > 1 ? 'var(--color-up)' : scenario.profitFactor < 1 ? 'var(--color-down)' : 'var(--color-ink-50)'

  return (
    <section className="mt-8 border-y border-[rgb(var(--overlay)/0.11)] py-5" aria-labelledby="risk-reward-calculator-title">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
        <div>
          <h3 id="risk-reward-calculator-title" className="text-[17px] font-semibold tracking-[-0.015em] text-ink-50">{copy.title}</h3>
          <p className="mt-1.5 max-w-[520px] text-[13px] font-medium leading-5 text-ink-100">{copy.body}</p>
        </div>
        <div className="shrink-0 text-[12.5px] font-medium text-ink-100">{copy.assumption}</div>
      </div>

      <div className="mt-6 grid gap-6 sm:grid-cols-2 sm:gap-8">
        <div className="block">
          <span className="flex items-baseline justify-between gap-4">
            <span className="text-[13.5px] font-semibold text-ink-100">{copy.winRate}</span>
            <span className="flex items-center gap-2.5">
              <span className="flex items-baseline gap-1 font-mono text-[20px] font-semibold tabular-nums text-ink-50">
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={winRateText}
                  aria-label={copy.winRate}
                  onChange={(event) => {
                    const next = event.target.value.replace(/\D/g, '').slice(0, 2)
                    setWinRateText(next)
                  }}
                  onBlur={commitWinRate}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') event.currentTarget.blur()
                    if (event.key === 'ArrowUp') {
                      event.preventDefault()
                      updateWinRate(winRate + 1)
                    }
                    if (event.key === 'ArrowDown') {
                      event.preventDefault()
                      updateWinRate(winRate - 1)
                    }
                  }}
                  className="w-10 border-0 bg-transparent p-0 text-right font-mono text-[20px] font-semibold tabular-nums text-ink-50 outline-none selection:bg-[rgb(var(--overlay)/0.14)]"
                />
                <span>%</span>
              </span>
              <CalculatorStepper
                onDecrease={() => updateWinRate(winRate - 1)}
                onIncrease={() => updateWinRate(winRate + 1)}
                decreaseLabel={`${copy.decrease}: ${copy.winRate}`}
                increaseLabel={`${copy.increase}: ${copy.winRate}`}
              />
            </span>
          </span>
          <input
            type="range"
            min={1}
            max={99}
            step={1}
            value={winRate}
            aria-label={copy.winRate}
            onChange={(event) => updateWinRate(Number(event.target.value))}
            className="mt-3 h-1.5 w-full cursor-pointer"
            style={{ accentColor: 'var(--color-ink-50)' }}
          />
        </div>

        <div className="block">
          <span className="flex items-baseline justify-between gap-4">
            <span className="text-[13.5px] font-semibold text-ink-100">{copy.reward}</span>
            <span className="flex items-center gap-2.5">
              <span className="flex shrink-0 items-baseline gap-1.5 whitespace-nowrap font-mono text-[20px] font-semibold tabular-nums text-ink-50">
                <span className="shrink-0">1 :</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={rewardText}
                  aria-label={copy.reward}
                  onChange={(event) => {
                    const next = event.target.value.replace('.', ',')
                    if (/^\d{0,2}(?:,\d?)?$/.test(next)) setRewardText(next)
                  }}
                  onBlur={commitReward}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') event.currentTarget.blur()
                    if (event.key === 'ArrowUp') {
                      event.preventDefault()
                      updateReward(rewardR + 0.1)
                    }
                    if (event.key === 'ArrowDown') {
                      event.preventDefault()
                      updateReward(rewardR - 0.1)
                    }
                  }}
                  className="w-10 border-0 bg-transparent p-0 text-right font-mono text-[20px] font-semibold tabular-nums text-ink-50 outline-none selection:bg-[rgb(var(--overlay)/0.14)]"
                />
              </span>
              <CalculatorStepper
                onDecrease={() => updateReward(rewardR - 0.1)}
                onIncrease={() => updateReward(rewardR + 0.1)}
                decreaseLabel={`${copy.decrease}: ${copy.reward}`}
                increaseLabel={`${copy.increase}: ${copy.reward}`}
              />
            </span>
          </span>
          <input
            type="range"
            min={0.2}
            max={5}
            step={0.1}
            value={rewardR}
            aria-label={copy.reward}
            onChange={(event) => updateReward(Number(event.target.value))}
            className="mt-3 h-1.5 w-full cursor-pointer"
            style={{ accentColor: 'var(--color-ink-50)' }}
          />
        </div>
      </div>

      <dl className="mt-6 grid grid-cols-2 gap-x-5 gap-y-5 border-t border-[rgb(var(--overlay)/0.09)] pt-5 sm:grid-cols-4 sm:divide-x sm:divide-[rgb(var(--overlay)/0.09)]">
        <CalculatorFact label={copy.profitFactor} value={profitFactor} color={profitFactorTone} />
        <CalculatorFact label={copy.expectancy} value={expectancy} color={expectancyTone} divided />
        <CalculatorFact label={copy.breakEven} value={`${number(scenario.breakEvenWinRate, 1)}%`} divided />
        <CalculatorFact label={copy.requiredReward} value={`1 : ${number(scenario.requiredRewardR)}`} divided />
      </dl>
      <p className="mt-5 text-[12.5px] font-medium leading-5 text-ink-100">{copy.note}</p>
    </section>
  )
}

function CalculatorStepper({
  onDecrease,
  onIncrease,
  decreaseLabel,
  increaseLabel,
}: {
  onDecrease: () => void
  onIncrease: () => void
  decreaseLabel: string
  increaseLabel: string
}) {
  const buttons = [
    { key: 'decrease', label: decreaseLabel, onClick: onDecrease, Icon: ChevronDown },
    { key: 'increase', label: increaseLabel, onClick: onIncrease, Icon: ChevronUp },
  ]

  return (
    <span className="flex items-center gap-1" role="group">
      {buttons.map(({ key, label, onClick, Icon }) => (
        <button
          key={key}
          type="button"
          aria-label={label}
          onClick={onClick}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[rgb(var(--overlay)/0.12)] bg-[rgb(var(--overlay)/0.025)] text-ink-100 shadow-[0_1px_0_rgb(var(--overlay)/0.04)] transition-[color,background-color,border-color,transform] hover:border-[rgb(var(--overlay)/0.22)] hover:bg-[rgb(var(--overlay)/0.07)] hover:text-ink-50 active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/35"
        >
          <Icon size={15} strokeWidth={2.25} aria-hidden="true" />
        </button>
      ))}
    </span>
  )
}

function CalculatorFact({ label, value, color, divided = false }: { label: string; value: string; color?: string; divided?: boolean }) {
  return (
    <div className={divided ? 'sm:pl-5' : ''}>
      <dt className="text-[12px] font-medium leading-4 text-ink-100">{label}</dt>
      <dd className="mt-2 font-mono text-[18px] font-semibold tabular-nums text-ink-50" style={color ? { color } : undefined}>{value}</dd>
    </div>
  )
}

function EvidenceContent({ copy, facts, count, step, trades }: { copy: ReviewCopy; facts: MetricFact[]; count: number; step: ReviewWorkspaceStep; trades: ComputedTrade[] }) {
  return (
    <div>
      <div className="flex items-end justify-between gap-4 border-b border-[rgb(var(--overlay)/0.1)] pb-4">
        <span className="max-w-[180px] text-[13.5px] font-medium leading-5 text-ink-100">{copy.sample}</span>
        <span className="font-mono text-[22px] font-semibold leading-none tabular-nums text-ink-50">{count}</span>
      </div>
      {count > 0 && count < 10 && (
        <p className="border-b border-[rgb(var(--overlay)/0.1)] py-4 text-[13px] font-medium leading-[1.55] text-ink-100">
          {copy.sampleLimited}
        </p>
      )}
      {facts.map((fact) => (
        <div key={fact.label} className="border-b border-[rgb(var(--overlay)/0.1)] py-4">
          <div className="text-[13.5px] font-semibold leading-5 text-ink-100">{fact.label}</div>
          <div
            className="mt-2 font-mono text-[23px] font-semibold leading-none tabular-nums tracking-[-0.025em] text-ink-50"
            style={{ color: fact.tone === 'up' ? 'var(--color-up)' : fact.tone === 'down' ? 'var(--color-down)' : undefined }}
          >
            {fact.value}
          </div>
          {fact.baselineValue && (
            <div className="mt-2.5 flex items-baseline justify-between gap-4 text-[12.5px] font-medium text-ink-100">
              <span>{copy.usualValue}</span>
              <span className="font-mono text-[13.5px] font-semibold tabular-nums text-ink-50">{fact.baselineValue}</span>
            </div>
          )}
        </div>
      ))}
      {step.id === 'source' && (
        <div className="pt-5">
          <div className="text-[13.5px] font-semibold text-ink-100">{copy.relatedTrades}</div>
          {trades.length === 0 ? (
            <p className="mt-2 text-[13px] font-medium leading-5 text-ink-100">{copy.noEvidence}</p>
          ) : (
            <div className="mt-3.5 space-y-3.5">
              <TradeFact label={copy.strongest} trade={trades[0]} />
              {trades.length > 1 && <TradeFact label={copy.weakest} trade={trades[trades.length - 1]} />}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function TradeFact({ label, trade }: { label: string; trade: ComputedTrade }) {
  const r = realizedR(trade)
  return (
    <div className="flex items-center justify-between gap-3 text-[13px]">
      <span className="min-w-0 truncate font-medium text-ink-50"><span className="mr-2 text-[11.5px] font-medium text-ink-100">{label}</span>{trade.symbol}</span>
      <span className="shrink-0 font-mono text-[13.5px] font-semibold" style={{ color: r > 0 ? 'var(--color-up)' : r < 0 ? 'var(--color-down)' : 'var(--color-ink-50)' }}>
        {r > 0 ? '+' : r < 0 ? '−' : ''}{Math.abs(r).toFixed(2)}R
      </span>
    </div>
  )
}

function buildGroups(steps: ReviewWorkspaceStep[], answers: Record<string, string>) {
  const groups: { id: string; label: ReviewWorkspaceStep['groupLabel']; start: number; end: number; complete: boolean }[] = []
  steps.forEach((step, index) => {
    const complete = step.optional
      ? step.fields.some((field) => (answers[field.id] ?? '').trim().length > 0)
      : workspaceStepComplete(step, answers)
    const existing = groups.find((group) => group.id === step.groupId)
    if (existing) {
      existing.end = index
      existing.complete = existing.complete && complete
    } else {
      groups.push({ id: step.groupId, label: step.groupLabel, start: index, end: index, complete })
    }
  })
  return groups
}

function ReviewMemo({
  analysis,
  steps,
  answers,
  stats,
  currency,
  lang,
  copy,
  copied,
  onCopy,
  onReopen,
  fmtSigned,
}: {
  analysis: Analysis
  steps: ReviewWorkspaceStep[]
  answers: Record<string, string>
  stats: ReturnType<typeof computePeriodStats>
  currency: Currency
  lang: Lang
  copy: ReviewCopy
  copied: boolean
  onCopy: () => void
  onReopen: () => void
  fmtSigned: (value: number) => string
}) {
  const memoHeadingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    memoHeadingRef.current?.focus({ preventScroll: true })
  }, [])
  const isV2 = analysis.version === 2
  const answeredSteps = steps.filter((step) => (
    (!isV2 || step.id !== 'rule')
    && step.fields.some((field) => (answers[field.id] ?? '').trim())
  ))
  const rule = answers['v2.rule.text']
  const measure = answers['v2.rule.measure']

  return (
    <div className="mt-9 grid gap-10 lg:grid-cols-[minmax(0,760px)_260px] lg:justify-between">
      <div>
        <h2 ref={memoHeadingRef} tabIndex={-1} className="text-[27px] font-semibold tracking-[-0.025em] text-ink-50 outline-none sm:text-[32px]">{copy.memoTitle}</h2>
        <p className="mt-3 max-w-[650px] text-[13px] leading-6 text-ink-100">{copy.memoBody}</p>

        <dl className="mt-7 grid grid-cols-2 gap-5 border-y border-[rgb(var(--overlay)/0.09)] py-5 sm:grid-cols-4 sm:divide-x sm:divide-[rgb(var(--overlay)/0.08)]">
          <MemoFact label={copy.result} value={fmtSigned(stats.netPnl)} tone={stats.netPnl} />
          <MemoFact label={copy.expectancy} value={`${stats.expectancyR >= 0 ? '+' : '−'}${Math.abs(stats.expectancyR).toFixed(2)}R`} tone={stats.expectancyR} divided />
          <MemoFact label={copy.winRate} value={`${Math.round(stats.winRate)}%`} divided />
          <MemoFact label={copy.sample} value={String(stats.count)} divided />
        </dl>

        {answeredSteps.length === 0 ? (
          <p className="mt-10 text-[13px] text-ink-100">{copy.noAnswers}</p>
        ) : (
          <div className="mt-10 space-y-10">
            {answeredSteps.map((step, index) => (
              <section key={step.id} className={index > 0 ? 'border-t border-[rgb(var(--overlay)/0.09)] pt-9' : ''}>
                <div className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.14em] text-accent">{String(index + 1).padStart(2, '0')} · {localized(step.title, lang)}</div>
                <h3 className="mt-2 text-[16px] font-semibold leading-6 text-ink-50">{localized(step.question, lang)}</h3>
                <div className="mt-5 space-y-5">
                  {step.fields.filter((field) => (answers[field.id] ?? '').trim()).map((field) => (
                    <div key={field.id}>
                      {step.fields.length > 1 && <div className="text-[9.5px] font-semibold uppercase tracking-[0.13em] text-ink-100">{localized(field.label, lang)}</div>}
                      <p className="mt-1.5 whitespace-pre-wrap text-[14px] leading-6 text-ink-50">{answerDisplay(field, answers[field.id], lang)}</p>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}

        {isV2 && rule && (
          <section className="mt-12 border-y border-accent/30 py-7">
            <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.15em] text-accent"><PanelMark /> {copy.rule}</div>
            <p className="mt-4 text-[20px] font-semibold leading-8 tracking-[-0.015em] text-ink-50">{rule}</p>
            {measure && (
              <div className="mt-5 border-l border-[rgb(var(--overlay)/0.18)] pl-4">
                <div className="text-[9.5px] font-semibold uppercase tracking-[0.13em] text-ink-100">{copy.measure}</div>
                <p className="mt-1.5 text-[13px] leading-6 text-ink-100">{measure}</p>
              </div>
            )}
          </section>
        )}
      </div>

      <aside className="lg:pt-2">
        <div className="sticky top-24 space-y-3 border-l border-[rgb(var(--overlay)/0.1)] pl-5">
          <button type="button" onClick={onCopy} className="flex min-h-11 w-full items-center gap-2 text-left text-[12px] font-medium text-ink-100 transition-colors hover:text-ink-50">
            {copied ? <Check size={14} className="text-up" /> : <Clipboard size={14} />}
            {copied ? copy.copied : copy.copy}
          </button>
          <button type="button" onClick={onReopen} className="flex min-h-11 w-full items-center gap-2 text-left text-[12px] font-medium text-ink-100 transition-colors hover:text-ink-50">
            <Pencil size={14} /> {copy.edit}
          </button>
          <div className="pt-2 font-mono text-[10px] text-ink-100">{periodLabel(analysis.type, analysis.period, lang)} · {formatMoney(Math.abs(stats.netPnl), currency)}</div>
        </div>
      </aside>
    </div>
  )
}

function MemoFact({ label, value, tone, divided = false }: { label: string; value: string; tone?: number; divided?: boolean }) {
  return (
    <div className={divided ? 'sm:pl-5' : ''}>
      <dt className="text-[9px] font-semibold uppercase tracking-[0.13em] text-ink-100">{label}</dt>
      <dd className="mt-2 font-mono text-[16px] font-semibold text-ink-50" style={tone == null ? undefined : { color: tone > 0 ? 'var(--color-up)' : tone < 0 ? 'var(--color-down)' : undefined }}>{value}</dd>
    </div>
  )
}

function buildMemoText(analysis: Analysis, steps: ReviewWorkspaceStep[], answers: Record<string, string>, lang: Lang): string {
  const lines = [analysis.title?.trim() || periodLabel(analysis.type, analysis.period, lang), '']
  steps.forEach((step) => {
    const values = step.fields
      .filter((field) => (answers[field.id] ?? '').trim())
      .map((field) => `${localized(field.label, lang)}: ${answerDisplay(field, answers[field.id], lang)}`)
    if (values.length === 0) return
    lines.push(localized(step.title, lang), ...values, '')
  })
  return lines.join('\n').trim()
}
