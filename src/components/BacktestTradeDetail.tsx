import { useEffect, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowDownRight, ArrowUpRight, Expand, Pencil, Trash2, X } from 'lucide-react'
import ImageLightbox from './ImageLightbox'
import StorageImage from './StorageImage'
import TickerLogo from './TickerLogo'
import { useT } from '../hooks/useT'
import { effectiveR, moneyFor, type ComputedBacktestTrade } from '../lib/backtests'
import { getCustomOptions } from '../lib/customOptions'
import {
  CHART_KINDS,
  ENTRY_CHECKLIST,
  QUALITY_GRADES,
  RISK_MINDSET,
  optionLabel,
  SESSION_LABELS,
  type TradePsych,
  type TradeResult,
} from '../lib/trades'
import { SessionSwatch } from './SessionMarker'
import { isReadonlyDemo } from '../lib/demoSession'
import { formatMoney, formatPrice, formatSize, type Currency } from '../lib/profile'
import { localeOf, type Lang } from '../lib/i18n'

interface Props {
  open: boolean
  trade: ComputedBacktestTrade | null
  capital: number
  defaultRiskPct: number
  currency: Currency
  onClose: () => void
  onEdit: () => void
  onDelete: () => void
}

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

export default function BacktestTradeDetail({ open, trade, capital, defaultRiskPct, currency, onClose, onEdit, onDelete }: Props) {
  const { t, lang } = useT()
  const [lightbox, setLightbox] = useState<number | null>(null)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open || !trade) {
    return null
  }

  const screenshots = trade.screenshots ?? []
  const psych: TradePsych = trade.psych ?? {}

  const r = effectiveR(trade)
  const money = moneyFor(trade, capital, defaultRiskPct)
  const moneyPct = capital > 0 ? (money / capital) * 100 : null
  const rDisplay = trade.rr ?? trade.rMultiple

  const isOpen = trade.status === 'open'
  const resultLabel = isOpen
    ? t('td.inProgress')
    : trade.effectiveResult === 'win'
      ? t('td.win')
      : trade.effectiveResult === 'lose'
        ? t('td.lose')
        : trade.effectiveResult === 'be'
          ? 'B/E'
          : '—'
  const resultTone = isOpen
    ? 'bg-accent-soft text-accent'
    : trade.effectiveResult === 'win'
      ? 'bg-up/15 text-up'
      : trade.effectiveResult === 'lose'
        ? 'bg-down/15 text-down'
        : 'bg-[rgb(var(--overlay)/0.06)] text-ink-100'

  const timeRange =
    trade.entryTime || trade.exitTime
      ? `${trade.entryTime || '--:--'} → ${trade.exitTime || '--:--'}`
      : '—'
  const moneyTone = money > 0 ? 'text-up' : money < 0 ? 'text-down' : 'text-ink-100'

  const stats: { label: string; value: ReactNode }[] = [
    { label: t('td.entry'), value: formatPrice(trade.entry) },
    { label: t('td.exit'), value: formatPrice(trade.exit) },
    { label: t('td.stopLoss'), value: formatPrice(trade.stop) },
    { label: t('td.takeProfit'), value: formatPrice(trade.takeProfit) },
    { label: t('td.size'), value: formatSize(trade.size) },
    { label: t('td.risk'), value: trade.riskPct != null ? `${trade.riskPct.toFixed(2)}%` : '—' },
    { label: 'R/R', value: trade.rr != null ? `${trade.rr.toFixed(2)}R` : '—' },
  ]

  const thesisRows = [
    { label: t('td.setupTag'), value: trade.setup },
    { label: t('td.htfPoi'), value: trade.htfPoi },
    { label: t('td.ltfEntry'), value: trade.ltfEntry },
  ].filter((row) => row.value?.trim())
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

  return (
    <AnimatePresence>
      {open && trade && (
        <>
          <motion.div
            key="bt-detail-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 z-[55] bg-black/65 backdrop-blur-md"
          />
          <div className="pointer-events-none fixed inset-0 z-[60] overflow-y-auto">
            <div className="flex min-h-full items-start justify-center px-4 py-10">
              <motion.div
                key="bt-detail"
                initial={{ opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 12 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="pointer-events-auto w-full max-w-[820px] overflow-hidden rounded-2xl border border-[rgb(var(--overlay)/0.10)] bg-ink-800 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.8)]"
              >
                <div className="flex items-center justify-between border-b border-[rgb(var(--overlay)/0.08)] px-5 py-3.5">
                  <span className="text-[10.5px] font-medium uppercase tracking-[0.22em] text-ink-100">{t('td.tradeDetail')}</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onDelete}
                      disabled={isReadonlyDemo()}
                      aria-label={t('common.delete')}
                      title={t('common.delete')}
                      className="inline-flex items-center justify-center rounded-lg border border-[rgb(var(--overlay)/0.08)] p-2 text-ink-100 transition-colors hover:border-down/40 hover:bg-down/10 hover:text-down"
                    >
                      <Trash2 size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={onEdit}
                      disabled={isReadonlyDemo()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-ink-50 px-3.5 py-2 text-[12.5px] font-medium text-ink-950 transition-colors hover:bg-white"
                    >
                      <Pencil size={13} /> {t('common.edit')}
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="ml-1 rounded-md p-1.5 text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.08)] hover:text-ink-50"
                      aria-label={t('common.close')}
                    >
                      <X size={16} />
                    </button>
                  </div>
                </div>

                <div className="max-h-[78dvh] space-y-3 overflow-y-auto px-5 py-5">
                  <Card className="p-5">
                    <div className="flex flex-wrap items-start gap-4">
                      <TickerLogo symbol={trade.symbol} size={38} />
                      <div className="min-w-0">
                        <h1 className="text-[22px] font-semibold tracking-tight text-ink-50">{trade.symbol}</h1>
                        <div className="mt-1 text-[12px] text-ink-100">{fmtDate(trade.date, lang)} · {timeRange}</div>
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
                          <span className="inline-flex items-center gap-1.5 rounded-md bg-[rgb(var(--overlay)/0.04)] px-2.5 py-1 text-[12px] text-ink-100">
                            <SessionSwatch session={trade.session} />
                            {SESSION_LABELS[trade.session]}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-5 flex flex-wrap items-end gap-x-5 gap-y-2 border-t border-[rgb(var(--overlay)/0.06)] pt-5">
                      <div>
                        <div className="text-[9.5px] uppercase tracking-[0.18em] text-ink-100">P&amp;L</div>
                        <div className={['mt-1 font-mono text-[30px] font-semibold leading-none tracking-tight tabular-nums', moneyTone].join(' ')}>
                          {isOpen ? '—' : `${money > 0 ? '+' : money < 0 ? '−' : ''}${formatMoney(Math.abs(money), currency)}`}
                        </div>
                      </div>
                      {!isOpen && moneyPct != null && (
                        <div className={['pb-0.5 font-mono text-[15px] tabular-nums', moneyTone].join(' ')}>
                          {moneyPct > 0 ? '+' : moneyPct < 0 ? '−' : ''}{Math.abs(moneyPct).toFixed(2)}%
                        </div>
                      )}
                      {!isOpen && (
                        <div className="pb-0.5 font-mono text-[15px] tabular-nums text-ink-100">
                          {r >= 0 ? '+' : '−'}{Math.abs(r).toFixed(2)}R
                        </div>
                      )}
                      {isOpen && rDisplay != null && (
                        <div className="pb-0.5 font-mono text-[15px] tabular-nums text-ink-100">
                          {rDisplay >= 0 ? '+' : '−'}{Math.abs(rDisplay).toFixed(2)}R
                        </div>
                      )}
                    </div>
                  </Card>

                  <Card className="p-5">
                    <Eyebrow>{t('td.process')}</Eyebrow>
                    <div className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[rgb(var(--overlay)/0.06)] bg-[rgb(var(--overlay)/0.04)] sm:grid-cols-4">
                      {stats.map((s) => (
                        <div key={s.label} className="bg-ink-900/40 px-4 py-3">
                          <div className="text-[9.5px] uppercase tracking-[0.18em] text-ink-100">{s.label}</div>
                          <div className="mt-1 font-mono text-[15px] text-ink-50">{s.value}</div>
                        </div>
                      ))}
                    </div>
                  </Card>

                  {hasReview && (
                    <Card className="p-5">
                      <Eyebrow>{t('td.performance')}</Eyebrow>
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
                                <span key={m} className="rounded-md border border-down/40 bg-down/10 px-2.5 py-1 text-[11.5px] font-medium text-down">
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
                                  {checklist.length}<span className="text-ink-100">/{checklistTotal}</span>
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
                    </Card>
                  )}

                  {hasThesis && (
                    <Card className="p-5">
                      <Eyebrow>{t('td.thesis')}</Eyebrow>
                      <div className="mt-4 flex flex-col gap-3.5">
                        {thesisRows.map((row) => (
                          <div key={row.label}>
                            <div className="text-[10px] uppercase tracking-[0.16em] text-ink-100">{row.label}</div>
                            <div className="mt-1 text-[13.5px] leading-relaxed text-ink-100">{row.value}</div>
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

                  {trade.notes?.trim() && (
                    <Card className="p-5">
                      <Eyebrow>{t('td.notes')}</Eyebrow>
                      <p className="mt-3 whitespace-pre-wrap text-[13.5px] leading-relaxed text-ink-100">{trade.notes}</p>
                    </Card>
                  )}

                  {screenshots.length > 0 && (
                    <Card className="p-5">
                      <div className="flex items-center justify-between">
                        <Eyebrow>
                          {t('td.screenshots')} <span className="text-ink-100">· {screenshots.length}</span>
                        </Eyebrow>
                        <span className="inline-flex items-center gap-1 text-[10.5px] text-ink-100">
                          <Expand size={11} /> {t('td.view')}
                        </span>
                      </div>
                      <div className={['mt-4 grid gap-4', screenshots.length === 1 ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'].join(' ')}>
                        {screenshots.map((s, idx) => {
                          const kind = CHART_KINDS.find((k) => k.id === s.kind)
                          return (
                            <div key={s.id} className="overflow-hidden rounded-xl border border-[rgb(var(--overlay)/0.08)] bg-[rgb(var(--overlay)/0.02)]">
                              <button
                                type="button"
                                onClick={() => setLightbox(idx)}
                                className="group/sc relative block w-full cursor-zoom-in"
                                aria-label={t('td.viewFullScreenshot')}
                              >
                                <StorageImage src={s.url} alt={s.caption || t('td.tradeScreenshot')} className="max-h-[360px] w-full object-contain transition-opacity group-hover/sc:opacity-95" draggable={false} />
                                {(s.kind || s.timeframe) && (
                                  <span className="pointer-events-none absolute left-2 top-2 inline-flex items-center gap-1.5 rounded-md bg-black/55 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-white backdrop-blur">
                                    {s.kind && <span className="h-1.5 w-1.5 rounded-sm" style={{ background: kind?.color }} />}
                                    {kind?.label}
                                    {s.timeframe ? ` · ${s.timeframe}` : ''}
                                  </span>
                                )}
                                <span className="pointer-events-none absolute bottom-2 right-2 flex items-center gap-1 rounded-md bg-black/55 px-2 py-1 text-[10px] uppercase tracking-wider text-ink-100 opacity-0 backdrop-blur transition-opacity group-hover/sc:opacity-100">
                                  <Expand size={11} /> {t('td.view')}
                                </span>
                              </button>
                              {s.caption && (
                                <p className="border-t border-[rgb(var(--overlay)/0.06)] px-3.5 py-2.5 text-[13px] leading-relaxed text-ink-100">{s.caption}</p>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    </Card>
                  )}
                </div>
              </motion.div>
            </div>
          </div>
          <ImageLightbox shots={screenshots} index={lightbox} onClose={() => setLightbox(null)} />
        </>
      )}
    </AnimatePresence>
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
              'rounded-full border px-2.5 py-1 text-[11.5px] font-medium',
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
