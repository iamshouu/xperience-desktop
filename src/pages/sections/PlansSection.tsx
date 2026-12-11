import { isReadonlyDemo } from '../../lib/demoSession'
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'motion/react'
import {
  ArrowDown,
  ArrowUp,
  Camera,
  ChevronRight,
  History,
  ListChecks,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import PlanFormModal from '../../components/PlanFormModal'
import StorageImage from '../../components/StorageImage'
import ConfirmDialog from '../../components/ConfirmDialog'
import EmptyInscription from '../../components/EmptyInscription'
import TickerLogo from '../../components/TickerLogo'
import { useT } from '../../hooks/useT'
import { useTradingPlans } from '../../hooks/useTradingPlans'
import { useTrades } from '../../hooks/useTrades'
import { localeOf } from '../../lib/i18n'
import {
  computePlanStats,
  parseIsoLocal,
  planTimeStatus,
  sortByTimeframe,
  todayIso,
  type PlanStats,
  type PlanNarrative,
  type PlanTimeStatus,
  type TradingPlan,
} from '../../lib/tradingPlans'
import { catchWrite } from '../../lib/reportError'

type PlanFilter = 'all' | PlanTimeStatus | 'attention'
type SortField = 'plan' | 'pair' | 'direction' | 'window' | 'readiness' | 'limits' | 'activity' | 'outcome'
type SortState = SortField | 'priority'
type SortDir = 'asc' | 'desc'

const STATUS_TONE: Record<PlanTimeStatus, string> = {
  active: 'bg-up',
  upcoming: 'bg-accent',
  done: 'bg-ink-500',
}

const DIRECTION_TONE: Record<PlanNarrative, string> = {
  bullish: 'text-up',
  bearish: 'text-down',
  neutral: 'text-ink-100',
}

const GROUPS: { id: PlanTimeStatus; labelKey: string }[] = [
  { id: 'active', labelKey: 'plans.group.active' },
  { id: 'upcoming', labelKey: 'plans.group.upcoming' },
  { id: 'done', labelKey: 'plans.group.done' },
]

function fmtShort(iso: string, locale = 'en-US'): string {
  const d = parseIsoLocal(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString(locale, { day: 'numeric', month: 'short' }).replace('.', '')
}

export function planDatesLabel(plan: TradingPlan, locale = 'en-US'): string {
  if (plan.dateFrom === plan.dateTo) return fmtShort(plan.dateFrom, locale)
  return `${fmtShort(plan.dateFrom, locale)} — ${fmtShort(plan.dateTo, locale)}`
}

export function PlanStatusTag({ status, t }: { status: PlanTimeStatus; t: (k: string) => string }) {
  return (
    <span className="inline-flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.14em] text-ink-100">
      <span aria-hidden className={['h-3 w-[3px] rounded-[1px]', STATUS_TONE[status]].join(' ')} />
      {t(`plans.status.${status}`)}
    </span>
  )
}

function DirectionText({ narrative, t }: { narrative: PlanNarrative; t: (key: string) => string }) {
  return (
    <span className={['inline-block text-[11px] font-semibold uppercase leading-none tracking-[0.1em]', DIRECTION_TONE[narrative]].join(' ')}>
      {t(`plans.narrative.${narrative}`)}
    </span>
  )
}

function daysInclusive(a: string, b: string): number {
  const ms = parseIsoLocal(b).getTime() - parseIsoLocal(a).getTime()
  if (!Number.isFinite(ms)) return 1
  return Math.max(1, Math.round(ms / 86_400_000) + 1)
}

function planProgress(plan: TradingPlan, status: PlanTimeStatus): { current: number; total: number; pct: number } {
  const total = daysInclusive(plan.dateFrom, plan.dateTo)
  if (status === 'upcoming') return { current: 0, total, pct: 0 }
  if (status === 'done') return { current: total, total, pct: 100 }
  const current = Math.min(total, daysInclusive(plan.dateFrom, todayIso()))
  return { current, total, pct: (current / total) * 100 }
}

function usableSetups(plan: TradingPlan): string[] {
  return plan.setups.map((setup) => setup.trim()).filter(Boolean)
}

function readinessOf(plan: TradingPlan): { score: number; total: number; missing: string[] } {
  const checks = [
    { ready: plan.context.trim().length > 0, key: 'plans.detail.context' },
    { ready: plan.tda.length > 0, key: 'plans.detail.tda' },
    { ready: usableSetups(plan).length > 0, key: 'plans.detail.setups' },
    { ready: plan.maxRiskPct != null, key: 'plans.form.maxRisk' },
    { ready: plan.maxTrades != null, key: 'plans.form.maxTrades' },
  ]
  return {
    score: checks.filter((item) => item.ready).length,
    total: checks.length,
    missing: checks.filter((item) => !item.ready).map((item) => item.key),
  }
}

function chartsCount(plan: TradingPlan): number {
  return plan.tda.length + plan.updates.reduce((sum, update) => sum + update.shots.length, 0)
}

function limitsReached(stats: PlanStats): boolean {
  return (
    (stats.riskLimit != null && stats.riskLimit > 0 && stats.riskUsed > stats.riskLimit) ||
    (stats.tradesLimit != null && stats.tradesLimit > 0 && stats.tradesUsed > stats.tradesLimit)
  )
}

function needsAttention(plan: TradingPlan, stats: PlanStats, status: PlanTimeStatus): boolean {
  if (status === 'done') return plan.review.trim().length === 0 || limitsReached(stats)
  const coreMissing = plan.context.trim().length === 0 || plan.tda.length === 0 || usableSetups(plan).length === 0
  return coreMissing || limitsReached(stats)
}

function budgetPressure(stats: PlanStats): number {
  const ratios: number[] = []
  if (stats.riskLimit != null && stats.riskLimit > 0) ratios.push(stats.riskUsed / stats.riskLimit)
  if (stats.tradesLimit != null && stats.tradesLimit > 0) ratios.push(stats.tradesUsed / stats.tradesLimit)
  return ratios.length > 0 ? Math.max(...ratios) : -1
}

function signedR(value: number): string {
  return `${value >= 0 ? '+' : '−'}${Math.abs(value).toFixed(2)}R`
}

function SummaryMetric({ label, value, tone = 'default' }: { label: string; value: string; tone?: 'default' | 'up' | 'down' }) {
  return (
    <div className="min-w-0 px-4 py-3.5 first:pl-0 sm:px-5 sm:first:pl-0">
      <div className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-100">{label}</div>
      <div
        className={[
          'mt-1 font-mono text-[16px] font-semibold tabular-nums',
          tone === 'up' ? 'text-up' : tone === 'down' ? 'text-down' : 'text-ink-50',
        ].join(' ')}
      >
        {value}
      </div>
    </div>
  )
}

function PlanGroupLabel({ status, label }: { status: PlanTimeStatus; label: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-[12px] font-semibold leading-none tracking-[0.01em] text-ink-50">
      <span aria-hidden className={['h-3.5 w-[3px] rounded-[1px]', STATUS_TONE[status]].join(' ')} />
      {label}
    </span>
  )
}

function SortableTh({
  field,
  label,
  sortBy,
  sortDir,
  onSort,
  align = 'left',
  className = '',
}: {
  field: SortField
  label: string
  sortBy: SortState
  sortDir: SortDir
  onSort: (field: SortField) => void
  align?: 'left' | 'center' | 'right'
  className?: string
}) {
  const active = sortBy === field
  return (
    <th
      scope="col"
      aria-sort={active ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={['border-r border-[rgb(var(--overlay)/0.07)] px-3 py-3 font-semibold last:border-r-0', className].join(' ')}
    >
      <button
        type="button"
        onClick={() => onSort(field)}
        className={[
          'group inline-flex w-full items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] transition-colors',
          align === 'right'
            ? 'justify-end text-right'
            : align === 'center'
              ? 'justify-center text-center'
              : 'justify-start text-left',
          active ? 'text-ink-50' : 'text-ink-100 hover:text-ink-50',
        ].join(' ')}
      >
        {label}
        {active ? (
          sortDir === 'asc' ? <ArrowUp size={11} strokeWidth={2} /> : <ArrowDown size={11} strokeWidth={2} />
        ) : (
          <ArrowDown size={11} strokeWidth={2} className="opacity-0 transition-opacity group-hover:opacity-35" />
        )}
      </button>
    </th>
  )
}

function ReadinessMeter({ plan, t }: { plan: TradingPlan; t: (key: string) => string }) {
  const readiness = readinessOf(plan)
  const ready = readiness.score === readiness.total
  const missing = readiness.missing.map((key) => t(key)).join(', ')
  return (
    <div title={ready ? t('plans.table.ready') : `${t('plans.table.missing')}: ${missing}`}>
      <div className="flex items-baseline justify-between gap-3">
        <span className={['text-[10.5px] font-medium', ready ? 'text-ink-50' : 'text-ink-100'].join(' ')}>
          {ready ? t('plans.table.ready') : t('plans.table.needsWork')}
        </span>
        <span className="font-mono text-[10.5px] tabular-nums text-ink-100">
          {readiness.score}/{readiness.total}
        </span>
      </div>
      <div
        className="mt-2 grid grid-cols-5 gap-1"
        role="meter"
        aria-label={t('plans.table.readiness')}
        aria-valuemin={0}
        aria-valuemax={readiness.total}
        aria-valuenow={readiness.score}
      >
        {Array.from({ length: readiness.total }).map((_, index) => (
          <span
            key={index}
            aria-hidden
            className={[
              'h-[3px] rounded-[1px]',
              index < readiness.score ? 'bg-accent' : 'bg-[rgb(var(--overlay)/0.09)]',
            ].join(' ')}
          />
        ))}
      </div>
    </div>
  )
}

function BudgetLine({
  label,
  used,
  limit,
  unit = '',
  decimals = 0,
  overLabel,
}: {
  label: string
  used: number
  limit: number | null
  unit?: string
  decimals?: number
  overLabel: string
}) {
  const ratio = limit != null && limit > 0 ? used / limit : null
  const over = ratio != null && ratio > 1
  const full = ratio != null && ratio >= 1
  const value = `${used.toFixed(decimals)}${unit} / ${limit == null ? '—' : `${limit.toFixed(decimals)}${unit}`}`
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[10.5px] font-semibold text-ink-100">{label}</span>
        <span className={['font-mono text-[12px] font-semibold tabular-nums', over ? 'text-down' : 'text-ink-50'].join(' ')}>{value}</span>
      </div>
      <div
        className="mt-1.5 h-[4px] overflow-hidden rounded-[1px] bg-[rgb(var(--overlay)/0.08)]"
        role={ratio == null ? undefined : 'meter'}
        aria-label={ratio == null ? undefined : label}
        aria-valuemin={ratio == null ? undefined : 0}
        aria-valuemax={ratio == null ? undefined : limit ?? undefined}
        aria-valuenow={ratio == null ? undefined : Math.min(used, limit ?? used)}
        aria-valuetext={ratio == null ? undefined : over ? `${value}. ${overLabel}` : value}
      >
        {ratio != null && (
          <span
            aria-hidden
            className={['block h-full', over ? 'bg-down' : full || ratio >= 0.8 ? 'bg-accent' : 'bg-ink-300'].join(' ')}
            style={{ width: `${Math.min(ratio, 1) * 100}%` }}
          />
        )}
      </div>
    </div>
  )
}

function LimitsCell({ stats, t }: { stats: PlanStats; t: (key: string) => string }) {
  return (
    <div className="w-full space-y-2 md:w-[170px]">
      <BudgetLine label={t('plans.table.risk')} used={stats.riskUsed} limit={stats.riskLimit} unit="%" decimals={1} overLabel={t('plans.table.limitExceeded')} />
      <BudgetLine label={t('plans.table.trades')} used={stats.tradesUsed} limit={stats.tradesLimit} overLabel={t('plans.table.limitExceeded')} />
    </div>
  )
}

function OutcomeBar({ value }: { value: number }) {
  const width = Math.max(2, Math.round(Math.min(Math.abs(value) / 3, 1) * 24))
  return (
    <span aria-hidden className="relative inline-block h-[5px] w-[52px] overflow-hidden rounded-[1px] bg-[rgb(var(--overlay)/0.07)]">
      <span className="absolute inset-y-0 left-1/2 w-px bg-[rgb(var(--overlay)/0.22)]" />
      <span
        className={[
          'absolute inset-y-0',
          value > 0 ? 'left-1/2 bg-up' : value < 0 ? 'right-1/2 bg-down' : 'left-1/2 bg-ink-300',
        ].join(' ')}
        style={{ width }}
      />
    </span>
  )
}

function OutcomeCell({ stats, t }: { stats: PlanStats; t: (key: string) => string }) {
  const decided = stats.wins + stats.losses
  const hasOutcome = decided > 0 || stats.rSum !== 0
  return (
    <div className="min-w-0 md:min-w-[130px]">
      {hasOutcome ? (
        <div className="flex items-center gap-2">
          <OutcomeBar value={stats.rSum} />
          <span className={['font-mono text-[14.5px] font-semibold tabular-nums', stats.rSum > 0 ? 'text-up' : stats.rSum < 0 ? 'text-down' : 'text-ink-50'].join(' ')}>
            {signedR(stats.rSum)}
          </span>
        </div>
      ) : (
        <span className="font-mono text-[14.5px] font-semibold text-ink-300">—</span>
      )}
      <div className="mt-1.5 flex items-center gap-2 font-mono text-[11px] font-medium text-ink-100">
        <span>{stats.tradesUsed} {t('plans.table.trades')}</span>
        {decided > 0 && <span>· {stats.winRate?.toFixed(0)}%</span>}
      </div>
    </div>
  )
}

function WindowCell({
  plan,
  status,
  locale,
  t,
}: {
  plan: TradingPlan
  status: PlanTimeStatus
  locale: string
  t: (key: string, vars?: Record<string, string | number>) => string
}) {
  const progress = planProgress(plan, status)
  return (
    <div className="min-w-0 md:min-w-[190px]">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[12px] font-semibold leading-none text-ink-100">{t(`plans.period.${plan.period}`)}</span>
        {status === 'active' && (
          <span className="font-mono text-[13px] font-bold leading-none tracking-[-0.02em] tabular-nums text-ink-50">{t('plans.card.day', { d: progress.current, n: progress.total })}</span>
        )}
      </div>
      <div className="mt-1.5 font-mono text-[14px] font-semibold leading-none tracking-[-0.02em] tabular-nums text-ink-50">{planDatesLabel(plan, locale)}</div>
      <div
        className="mt-2.5 h-[5px] overflow-hidden rounded-[1px] bg-[rgb(var(--overlay)/0.1)]"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={progress.total}
        aria-valuenow={progress.current}
      >
        <span
          aria-hidden
          className={['block h-full', status === 'active' ? 'bg-accent' : status === 'done' ? 'bg-ink-500' : 'bg-transparent'].join(' ')}
          style={{ width: `${progress.pct}%` }}
        />
      </div>
    </div>
  )
}

function QuickBrief({
  plan,
  locale,
  t,
  onOpen,
  onEdit,
}: {
  plan: TradingPlan
  locale: string
  t: (key: string) => string
  onOpen: () => void
  onEdit: () => void
}) {
  const shots = plan.tda.length > 0
    ? sortByTimeframe(plan.tda)
    : plan.updates.flatMap((update) => update.shots)
  const latestUpdate = [...plan.updates].sort((a, b) => b.createdAt - a.createdAt)[0]
  const latestDate = latestUpdate
    ? new Date(latestUpdate.createdAt).toLocaleDateString(locale, { day: 'numeric', month: 'short' }).replace('.', '')
    : null
  const readiness = readinessOf(plan)
  const missing = readiness.missing.map((key) => t(key)).join(', ')
  const setups = usableSetups(plan)

  return (
    <motion.div
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      className="grid gap-6 px-3 py-5 lg:grid-cols-[1.15fr_.85fr] lg:px-5"
    >
      <div className="min-w-0 space-y-5">
        {readiness.missing.length > 0 && (
          <div className="border-l-2 border-accent/70 pl-3 text-[10.5px] leading-relaxed text-ink-200">
            <span className="font-medium text-ink-100">{t('plans.table.missing')}:</span> {missing}
          </div>
        )}
        <section>
          <h3 className="text-[9.5px] font-medium uppercase tracking-[0.16em] text-ink-100">{t('plans.detail.context')}</h3>
          <p className={['mt-2 text-[12.5px] leading-relaxed', plan.context ? 'text-ink-100' : 'text-ink-300'].join(' ')}>
            {plan.context || t('plans.table.notAdded')}
          </p>
        </section>

        <div className="grid gap-5 sm:grid-cols-2">
          <section>
            <h3 className="text-[9.5px] font-medium uppercase tracking-[0.16em] text-ink-100">{t('plans.detail.setups')}</h3>
            {setups.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {setups.map((setup) => (
                  <span key={setup} className="rounded-md border border-[rgb(var(--overlay)/0.09)] bg-[rgb(var(--overlay)/0.025)] px-2 py-1 text-[10.5px] text-ink-100">
                    {setup}
                  </span>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-[11.5px] text-ink-300">{t('plans.table.notAdded')}</p>
            )}
          </section>
          <section>
            <h3 className="text-[9.5px] font-medium uppercase tracking-[0.16em] text-ink-100">{t('plans.detail.rules')}</h3>
            <p className={['mt-2 text-[11.5px] leading-relaxed', plan.notes ? 'text-ink-100' : 'text-ink-300'].join(' ')}>
              {plan.notes || t('plans.table.notAdded')}
            </p>
          </section>
        </div>
      </div>

      <div className="min-w-0 border-t border-[rgb(var(--overlay)/0.07)] pt-5 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
        <section>
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-[9.5px] font-medium uppercase tracking-[0.16em] text-ink-100">{t('plans.detail.tda')}</h3>
            {shots.length > 0 && <span className="font-mono text-[9.5px] text-ink-100">{shots.length}</span>}
          </div>
          {shots.length > 0 ? (
            <div className="mt-2 grid grid-cols-3 gap-1.5">
              {shots.slice(0, 3).map((shot, index) => (
                <span key={shot.id} className="relative h-[68px] overflow-hidden rounded-md border border-[rgb(var(--overlay)/0.08)]">
                  <StorageImage src={shot.url} alt={shot.caption || `${plan.symbol} chart ${index + 1}`} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                  {shot.timeframe && (
                    <span className="absolute left-1 top-1 rounded-[3px] bg-black/70 px-1 py-px font-mono text-[8px] text-white">{shot.timeframe}</span>
                  )}
                </span>
              ))}
            </div>
          ) : (
            <p className="mt-2 text-[11.5px] text-ink-300">{t('plans.table.notAdded')}</p>
          )}
        </section>

        {latestUpdate && (
          <section className="mt-5 border-t border-[rgb(var(--overlay)/0.07)] pt-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-[9.5px] font-medium uppercase tracking-[0.16em] text-ink-100">{t('plans.detail.updates')}</h3>
              <span className="font-mono text-[9.5px] text-ink-100">{latestDate}</span>
            </div>
            {latestUpdate.narrative && <div className="mt-2"><DirectionText narrative={latestUpdate.narrative} t={t} /></div>}
            {latestUpdate.note && <p className="mt-2 line-clamp-3 text-[11.5px] leading-relaxed text-ink-100">{latestUpdate.note}</p>}
          </section>
        )}

        {plan.review && (
          <section className="mt-5 border-t border-[rgb(var(--overlay)/0.07)] pt-4">
            <h3 className="text-[9.5px] font-medium uppercase tracking-[0.16em] text-ink-100">{t('plans.detail.review')}</h3>
            <p className="mt-2 line-clamp-3 text-[11.5px] leading-relaxed text-ink-100">{plan.review}</p>
          </section>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[rgb(var(--overlay)/0.07)] pt-4">
          <button type="button" onClick={onOpen} className="inline-flex items-center gap-1.5 rounded-lg bg-ink-50 px-3.5 py-2 text-[11.5px] font-medium text-ink-950 transition-colors hover:bg-white [[data-theme=light]_&]:hover:bg-ink-50">
            {t('plans.table.open')} <ChevronRight size={13} />
          </button>
          <button type="button" onClick={onEdit} className="inline-flex items-center gap-1.5 rounded-lg border border-[rgb(var(--overlay)/0.1)] bg-[rgb(var(--overlay)/0.025)] px-3.5 py-2 text-[11.5px] font-medium text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.055)] hover:text-ink-50" disabled={isReadonlyDemo()}>
            <Pencil size={12} /> {t('common.edit')}
          </button>
        </div>
      </div>
    </motion.div>
  )
}

function PlanIdentity({
  plan,
  expanded,
  onToggle,
  onOpen,
  t,
}: {
  plan: TradingPlan
  expanded: boolean
  onToggle: () => void
  onOpen: () => void
  t: (key: string) => string
}) {
  const shot = plan.tda[0] ?? plan.updates.flatMap((update) => update.shots)[0]
  return (
    <div className="flex min-w-[280px] items-center gap-2.5">
      <button
        type="button"
        onClick={(event) => { event.stopPropagation(); onToggle() }}
        aria-expanded={expanded}
        aria-label={`${t(expanded ? 'plans.table.collapse' : 'plans.table.expand')}: ${plan.title}`}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.05)] hover:text-ink-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
      >
        <ChevronRight size={14} className={['transition-transform', expanded ? 'rotate-90' : ''].join(' ')} />
      </button>
      {shot ? (
        <span className="relative h-9 w-12 shrink-0 overflow-hidden rounded-md border border-[rgb(var(--overlay)/0.08)]">
          <StorageImage src={shot.url} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
          {shot.timeframe && <span className="absolute bottom-0.5 right-0.5 bg-black/70 px-0.5 font-mono text-[7px] text-white">{shot.timeframe}</span>}
        </span>
      ) : (
        <span className="flex h-9 w-12 shrink-0 items-center justify-center rounded-md border border-dashed border-[rgb(var(--overlay)/0.11)] text-ink-500">
          <ListChecks size={14} strokeWidth={1.5} />
        </span>
      )}
      <div className="min-w-0">
        <button type="button" onClick={(event) => { event.stopPropagation(); onOpen() }} className="block max-w-[245px] truncate text-left text-[12.5px] font-medium text-ink-50 transition-colors hover:text-accent">
          {plan.title}
        </button>
        <p className={['mt-0.5 max-w-[260px] truncate text-[10.5px]', plan.context ? 'text-ink-100' : 'text-ink-300'].join(' ')}>
          {plan.context || t('plans.table.notAdded')}
        </p>
      </div>
    </div>
  )
}

function ActivityCell({ plan, locale, t }: { plan: TradingPlan; locale: string; t: (key: string) => string }) {
  const charts = chartsCount(plan)
  const latest = [...plan.updates].sort((a, b) => b.createdAt - a.createdAt)[0]
  return (
    <div className="min-w-[128px]">
      <div className="flex items-center gap-3.5 font-mono text-[13.5px] font-bold leading-none tracking-[-0.02em] tabular-nums text-ink-50">
        <span className="inline-flex items-center gap-1.5" aria-label={`${charts} ${t('plans.table.charts')}`}><Camera size={14} strokeWidth={1.9} /> {charts}</span>
        <span className="inline-flex items-center gap-1.5" aria-label={`${plan.updates.length} ${t('plans.table.updates')}`}><History size={14} strokeWidth={1.9} /> {plan.updates.length}</span>
      </div>
      {latest && (
        <div className="mt-2 font-mono text-[12px] font-semibold leading-none tracking-[-0.015em] tabular-nums text-ink-100">
          {new Date(latest.createdAt).toLocaleDateString(locale, { day: 'numeric', month: 'short' }).replace('.', '')}
        </div>
      )}
    </div>
  )
}

function PlaybookCell({ plan, t }: { plan: TradingPlan; t: (key: string) => string }) {
  const setups = usableSetups(plan)
  if (setups.length === 0) return <span className="text-[11px] text-ink-300">{t('plans.table.notAdded')}</span>
  return (
    <div className="max-w-[190px]" title={setups.join(' · ')}>
      <div className="truncate text-[11.5px] text-ink-100">{setups[0]}</div>
      {setups.length > 1 && <div className="mt-1 font-mono text-[9.5px] text-ink-100">+{setups.length - 1}</div>}
    </div>
  )
}

function PlansSkeleton() {
  return (
    <div className="mt-7 animate-pulse" aria-hidden>
      <div className="grid grid-cols-2 border-y border-[rgb(var(--overlay)/0.07)] sm:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => <div key={index} className="h-[66px] border-r border-[rgb(var(--overlay)/0.05)] last:border-r-0" />)}
      </div>
      <div className="mt-5 h-10 border-y border-[rgb(var(--overlay)/0.06)] bg-[rgb(var(--overlay)/0.02)]" />
      {Array.from({ length: 5 }).map((_, index) => (
        <div key={index} className="flex h-[68px] items-center gap-5 border-b border-[rgb(var(--overlay)/0.05)] px-3">
          <span className="h-3 w-52 rounded bg-[rgb(var(--overlay)/0.06)]" />
          <span className="h-3 w-20 rounded bg-[rgb(var(--overlay)/0.05)]" />
          <span className="ml-auto h-3 w-28 rounded bg-[rgb(var(--overlay)/0.05)]" />
        </div>
      ))}
    </div>
  )
}

export default function PlansSection() {
  const { t, lang } = useT()
  const locale = localeOf(lang)
  const navigate = useNavigate()
  const { plans, loaded, create, update, remove } = useTradingPlans()
  const trades = useTrades()
  const searchRef = useRef<HTMLInputElement>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<TradingPlan | null>(null)
  const [filter, setFilter] = useState<PlanFilter>('all')
  const [query, setQuery] = useState('')
  const [sortBy, setSortBy] = useState<SortState>('priority')
  const [sortDir, setSortDir] = useState<SortDir>('asc')
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<TradingPlan | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteFailed, setDeleteFailed] = useState(false)

  const statsById = useMemo(() => {
    const tradesByPlan = new Map<string, typeof trades>()
    for (const trade of trades) {
      if (!trade.planId) continue
      const bucket = tradesByPlan.get(trade.planId)
      if (bucket) bucket.push(trade)
      else tradesByPlan.set(trade.planId, [trade])
    }
    const map = new Map<string, PlanStats>()
    for (const plan of plans) map.set(plan.id, computePlanStats(plan, tradesByPlan.get(plan.id) ?? []))
    return map
  }, [plans, trades])

  const statusById = useMemo(() => {
    const map = new Map<string, PlanTimeStatus>()
    for (const plan of plans) map.set(plan.id, planTimeStatus(plan))
    return map
  }, [plans])

  const counts = useMemo(() => {
    const result: Record<PlanFilter, number> = { all: plans.length, active: 0, upcoming: 0, done: 0, attention: 0 }
    for (const plan of plans) {
      const status = statusById.get(plan.id) ?? 'done'
      const stats = statsById.get(plan.id)
      result[status]++
      if (stats && needsAttention(plan, stats, status)) result.attention++
    }
    return result
  }, [plans, statsById, statusById])

  const summary = useMemo(() => {
    const active = plans.filter((plan) => statusById.get(plan.id) === 'active')
    const live = plans.filter((plan) => statusById.get(plan.id) !== 'done')
    const ready = live.filter((plan) => {
      const stats = statsById.get(plan.id)
      return readinessOf(plan).score === 5 && stats != null && !limitsReached(stats)
    }).length
    let riskUsed = 0
    let riskLimit = 0
    let netR = 0
    for (const plan of plans) {
      const stats = statsById.get(plan.id)
      if (!stats) continue
      netR += stats.rSum
      if (statusById.get(plan.id) === 'active' && stats.riskLimit != null) {
        riskUsed += stats.riskUsed
        riskLimit += stats.riskLimit
      }
    }
    return { active: active.length, ready, live: live.length, riskUsed, riskLimit, netR }
  }, [plans, statsById, statusById])

  const visibleGroups = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase(locale)
    const matchesQuery = (plan: TradingPlan) => {
      if (!needle) return true
      return [plan.title, plan.symbol, plan.context, plan.notes, ...plan.setups]
        .join(' ')
        .toLocaleLowerCase(locale)
        .includes(needle)
    }
    const compare = (a: TradingPlan, b: TradingPlan) => {
      const aStats = statsById.get(a.id)!
      const bStats = statsById.get(b.id)!
      const status = statusById.get(a.id) ?? 'done'
      let value: number
      if (sortBy === 'plan') value = a.title.localeCompare(b.title, locale)
      else if (sortBy === 'pair') value = a.symbol.localeCompare(b.symbol, locale)
      else if (sortBy === 'direction') value = a.narrative.localeCompare(b.narrative, locale)
      else if (sortBy === 'readiness') value = readinessOf(a).score - readinessOf(b).score
      else if (sortBy === 'limits') value = budgetPressure(aStats) - budgetPressure(bStats)
      else if (sortBy === 'activity') {
        const aActivity = a.updates.reduce((latest, item) => Math.max(latest, item.createdAt), a.createdAt)
        const bActivity = b.updates.reduce((latest, item) => Math.max(latest, item.createdAt), b.createdAt)
        value = aActivity - bActivity
      } else if (sortBy === 'outcome') value = aStats.rSum - bStats.rSum
      else if (sortBy === 'window') {
        value = a.dateFrom.localeCompare(b.dateFrom) || a.dateTo.localeCompare(b.dateTo)
      } else {
        const aDate = status === 'active' ? a.dateTo : status === 'upcoming' ? a.dateFrom : a.dateTo
        const bDate = status === 'active' ? b.dateTo : status === 'upcoming' ? b.dateFrom : b.dateTo
        value = aDate.localeCompare(bDate)
        if (status === 'done') value *= -1
      }
      if (value === 0) value = b.createdAt - a.createdAt
      return sortDir === 'asc' ? value : -value
    }

    return GROUPS.map((group) => ({
      ...group,
      plans: plans
        .filter((plan) => {
          const status = statusById.get(plan.id) ?? 'done'
          if (status !== group.id || !matchesQuery(plan)) return false
          if (filter === 'all') return true
          if (filter === 'attention') {
            const stats = statsById.get(plan.id)
            return stats != null && needsAttention(plan, stats, status)
          }
          return status === filter
        })
        .sort(compare),
    })).filter((group) => group.plans.length > 0)
  }, [filter, locale, plans, query, sortBy, sortDir, statsById, statusById])

  const shownCount = visibleGroups.reduce((sum, group) => sum + group.plans.length, 0)
  const visibleR = visibleGroups.reduce(
    (sum, group) => sum + group.plans.reduce((inner, plan) => inner + (statsById.get(plan.id)?.rSum ?? 0), 0),
    0,
  )

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (formOpen || event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target as HTMLElement | null
      const typing = target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.isContentEditable
      if (event.key === '/' && !typing) {
        event.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [formOpen])

  const savePlan = (plan: TradingPlan) => {
    if (editing) {
      update(plan.id, {
        period: plan.period,
        dateFrom: plan.dateFrom,
        dateTo: plan.dateTo,
        title: plan.title,
        symbol: plan.symbol,
        narrative: plan.narrative,
        maxRiskPct: plan.maxRiskPct,
        maxTrades: plan.maxTrades,
        notes: plan.notes,
      })
    } else {
      void create(plan).catch(catchWrite('plans.create'))
    }
    setEditing(null)
  }

  const editPlan = (plan: TradingPlan) => {
    setEditing(plan)
    setFormOpen(true)
  }

  const askDelete = (plan: TradingPlan) => {
    setDeleteFailed(false)
    setDeleteTarget(plan)
  }

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return
    setDeleting(true)
    setDeleteFailed(false)
    try {
      await remove(deleteTarget)
      setDeleteTarget(null)
    } catch (error) {
      console.error('[plans] delete failed:', error)
      setDeleteFailed(true)
    } finally {
      setDeleting(false)
    }
  }

  const toggleSort = (field: SortField) => {
    if (field === sortBy) {
      setSortDir((dir) => dir === 'asc' ? 'desc' : 'asc')
      return
    }
    setSortBy(field)
    setSortDir(['readiness', 'limits', 'activity', 'outcome'].includes(field) ? 'desc' : 'asc')
  }

  const resetFilters = () => {
    setFilter('all')
    setQuery('')
  }

  const filterItems: { id: PlanFilter; label: string }[] = [
    { id: 'all', label: t('common.all') },
    { id: 'active', label: t('plans.group.active') },
    { id: 'upcoming', label: t('plans.group.upcoming') },
    { id: 'done', label: t('plans.group.done') },
    { id: 'attention', label: t('plans.table.attention') },
  ]

  return (
    <div className="pb-6 pt-14">
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[32px] font-semibold leading-[0.96] tracking-[-0.04em] text-ink-50 sm:text-[38px] lg:text-[42px]">
            {t('plans.title')}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => { setEditing(null); setFormOpen(true) }}
          aria-label={t('plans.new')}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-ink-50 px-4 py-2 text-[12.5px] font-medium text-ink-950 transition-colors hover:bg-white active:scale-[0.98] [[data-theme=light]_&]:hover:bg-ink-50" disabled={isReadonlyDemo()}
        >
          <Plus size={14} /> <span className="hidden sm:inline">{t('plans.new')}</span>
        </button>
      </div>

      {!loaded ? (
        <PlansSkeleton />
      ) : plans.length === 0 ? (
        <EmptyInscription title={t('plans.empty.title')} desc={t('plans.empty.desc')} />
      ) : (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="mt-7"
        >
          <div className="grid grid-cols-2 border-y border-[rgb(var(--overlay)/0.08)] sm:grid-cols-4 sm:divide-x sm:divide-[rgb(var(--overlay)/0.07)]">
            <SummaryMetric label={t('plans.summary.active')} value={String(summary.active)} />
            <SummaryMetric label={t('plans.summary.ready')} value={`${summary.ready}/${summary.live}`} />
            <SummaryMetric label={t('plans.summary.risk')} value={summary.riskLimit > 0 ? `${summary.riskUsed.toFixed(1)}% / ${summary.riskLimit.toFixed(1)}%` : '—'} />
            <SummaryMetric label={t('plans.summary.net')} value={signedR(summary.netR)} tone={summary.netR > 0 ? 'up' : summary.netR < 0 ? 'down' : 'default'} />
          </div>

          <div className="flex flex-col gap-3 border-b border-[rgb(var(--overlay)/0.08)] py-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="xp-tabs flex max-w-full items-center gap-1 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {filterItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFilter(item.id)}
                  aria-pressed={filter === item.id}
                  className={[
                    'inline-flex shrink-0 items-center gap-2 rounded-md px-3 py-2 text-[12.5px] font-semibold transition-colors',
                    filter === item.id ? 'bg-ink-50 text-ink-950' : 'text-ink-100 hover:bg-[rgb(var(--overlay)/0.04)] hover:text-ink-50',
                  ].join(' ')}
                >
                  {item.label}
                  <span className={['font-mono text-[11px] font-semibold tabular-nums', filter === item.id ? 'text-ink-700' : 'text-ink-100'].join(' ')}>{counts[item.id]}</span>
                </button>
              ))}
            </div>

            <div className="flex h-9 w-full items-center gap-2 rounded-lg border border-[rgb(var(--overlay)/0.09)] bg-[rgb(var(--overlay)/0.02)] px-3 transition-colors focus-within:border-[rgb(var(--overlay)/0.2)] lg:w-[290px]">
              <Search size={13} className="shrink-0 text-ink-100" />
              <input
                ref={searchRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    setQuery('')
                    event.currentTarget.blur()
                  }
                }}
                aria-label={t('common.search')}
                aria-keyshortcuts="/"
                placeholder={t('plans.table.search')}
                className="min-w-0 flex-1 bg-transparent text-[11.5px] text-ink-50 outline-none placeholder:text-ink-300"
              />
              {query ? (
                <button type="button" onClick={() => setQuery('')} aria-label={t('common.reset')} className="text-ink-100 transition-colors hover:text-ink-50"><X size={12} /></button>
              ) : (
                <kbd className="rounded-[3px] border border-[rgb(var(--overlay)/0.1)] px-1 font-mono text-[9px] text-ink-100">/</kbd>
              )}
            </div>
          </div>

          {shownCount === 0 ? (
            <EmptyInscription
              title={t('plans.table.noMatches')}
              desc={t('plans.table.noMatchesDesc')}
              action={(
                <button type="button" onClick={resetFilters} className="rounded-lg border border-[rgb(var(--overlay)/0.1)] bg-[rgb(var(--overlay)/0.03)] px-4 py-2 text-[12px] font-medium text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.06)] hover:text-ink-50">
                  {t('common.reset')}
                </button>
              )}
            />
          ) : (
            <>
              <div className="hidden overflow-x-auto lg:block">
                <table className="w-full min-w-[1120px] border-collapse text-left 2xl:min-w-[1380px]">
                  <caption className="sr-only">{t('plans.title')}</caption>
                  <thead>
                    <tr className="border-b border-[rgb(var(--overlay)/0.08)] bg-[rgb(var(--overlay)/0.018)]">
                      <SortableTh field="plan" label={t('plans.table.plan')} sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />
                      <SortableTh field="pair" label={t('plans.table.pair')} sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />
                      <SortableTh field="direction" label={t('plans.table.direction')} sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} align="center" />
                      <SortableTh field="window" label={t('plans.table.window')} sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />
                      <th scope="col" className="hidden border-r border-[rgb(var(--overlay)/0.07)] px-3 py-3 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-100 2xl:table-cell">{t('plans.table.playbook')}</th>
                      <SortableTh field="readiness" label={t('plans.table.readiness')} sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />
                      <SortableTh field="limits" label={t('plans.table.limits')} sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />
                      <SortableTh field="activity" label={t('plans.table.activity')} sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} className="hidden 2xl:table-cell" />
                      <SortableTh field="outcome" label={t('plans.table.outcome')} sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />
                      <th scope="col" className="w-12 px-2 py-2.5"><span className="sr-only">{t('common.edit')}</span></th>
                    </tr>
                  </thead>
                  {visibleGroups.map((group) => {
                    const groupR = group.plans.reduce((sum, plan) => sum + (statsById.get(plan.id)?.rSum ?? 0), 0)
                    const attention = group.plans.filter((plan) => {
                      const stats = statsById.get(plan.id)
                      return stats != null && needsAttention(plan, stats, group.id)
                    }).length
                    return (
                      <tbody key={group.id}>
                        <tr>
                          <th scope="rowgroup" colSpan={10} className="border-b border-[rgb(var(--overlay)/0.08)] px-3 pb-2 pt-5 font-normal">
                            <div className="flex items-center gap-3">
                              <PlanGroupLabel status={group.id} label={t(group.labelKey)} />
                              <span className="font-mono text-[11.5px] font-semibold text-ink-100">{group.plans.length}</span>
                              {attention > 0 && <span className="text-[10.5px] font-medium text-ink-100">{attention} · {t('plans.table.attention')}</span>}
                              <span className={['ml-auto font-mono text-[11px] font-medium tabular-nums', groupR > 0 ? 'text-up' : groupR < 0 ? 'text-down' : 'text-ink-100'].join(' ')}>{signedR(groupR)}</span>
                            </div>
                          </th>
                        </tr>
                        {group.plans.map((plan) => {
                          const stats = statsById.get(plan.id)!
                          const expanded = expandedId === plan.id
                          const attentionNeeded = needsAttention(plan, stats, group.id)
                          return (
                            <Fragment key={plan.id}>
                              <tr
                                onClick={() => navigate(`/app/plans/${plan.id}`)}
                                className={['group cursor-pointer border-b border-[rgb(var(--overlay)/0.06)] transition-colors hover:bg-[rgb(var(--overlay)/0.032)] [&>*]:border-r [&>*]:border-[rgb(var(--overlay)/0.055)] [&>*:last-child]:border-r-0', expanded ? 'bg-[rgb(var(--overlay)/0.025)]' : ''].join(' ')}
                              >
                                <th scope="row" className={['px-2 py-2.5 text-left font-normal', attentionNeeded ? 'shadow-[inset_2px_0_0_0_var(--color-accent)]' : ''].join(' ')}>
                                  <PlanIdentity plan={plan} expanded={expanded} onToggle={() => setExpandedId(expanded ? null : plan.id)} onOpen={() => navigate(`/app/plans/${plan.id}`)} t={t} />
                                </th>
                                <td className="whitespace-nowrap px-3 py-2.5">
                                  <div className="flex items-center gap-2"><TickerLogo symbol={plan.symbol} size={18} /><span className="font-mono text-[12px] font-medium text-ink-50">{plan.symbol || '—'}</span></div>
                                </td>
                                <td className="px-3 py-2.5 text-center"><DirectionText narrative={plan.narrative} t={t} /></td>
                                <td className="px-3 py-2.5"><WindowCell plan={plan} status={group.id} locale={locale} t={t} /></td>
                                <td className="hidden px-3 py-2.5 2xl:table-cell"><PlaybookCell plan={plan} t={t} /></td>
                                <td className="px-3 py-2.5"><div className="w-[145px]"><ReadinessMeter plan={plan} t={t} /></div></td>
                                <td className="px-3 py-2.5"><LimitsCell stats={stats} t={t} /></td>
                                <td className="hidden px-3 py-2.5 2xl:table-cell"><ActivityCell plan={plan} locale={locale} t={t} /></td>
                                <td className="px-3 py-2.5"><OutcomeCell stats={stats} t={t} /></td>
                                <td className="px-2 py-2.5">
                                  <button type="button" onClick={(event) => { event.stopPropagation(); editPlan(plan) }} aria-label={`${t('common.edit')}: ${plan.title}`} className="flex h-8 w-8 items-center justify-center rounded-md text-ink-100 opacity-60 transition-colors hover:bg-[rgb(var(--overlay)/0.06)] hover:text-ink-50 hover:opacity-100 focus:opacity-100" disabled={isReadonlyDemo()}>
                                    <Pencil size={12.5} strokeWidth={1.75} />
                                  </button>
                                  <button type="button" onClick={(event) => { event.stopPropagation(); askDelete(plan) }} aria-label={`${t('plans.detail.delete')}: ${plan.title}`} className="mt-1 flex h-8 w-8 items-center justify-center rounded-md text-ink-100 opacity-60 transition-colors hover:bg-down/10 hover:text-down hover:opacity-100 focus:opacity-100" disabled={isReadonlyDemo()}>
                                    <Trash2 size={12.5} strokeWidth={1.75} />
                                  </button>
                                </td>
                              </tr>
                              {expanded && (
                                <tr className="border-b border-[rgb(var(--overlay)/0.08)] bg-[rgb(var(--overlay)/0.018)]">
                                  <td colSpan={10}><QuickBrief plan={plan} locale={locale} t={t} onOpen={() => navigate(`/app/plans/${plan.id}`)} onEdit={() => editPlan(plan)} /></td>
                                </tr>
                              )}
                            </Fragment>
                          )
                        })}
                      </tbody>
                    )
                  })}
                  <tfoot>
                    <tr className="border-t border-[rgb(var(--overlay)/0.09)]">
                      <td colSpan={10} className="px-3 py-4">
                        <div className="flex items-center justify-between gap-4 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-100">
                          <span>{t('plans.table.showing', { shown: shownCount, total: plans.length })}</span>
                          <span className={['font-mono text-[12px] font-medium', visibleR > 0 ? 'text-up' : visibleR < 0 ? 'text-down' : 'text-ink-100'].join(' ')}>{signedR(visibleR)}</span>
                        </div>
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              <div className="lg:hidden">
                {visibleGroups.map((group) => (
                  <section key={group.id} className="pt-5">
                    <div className="flex items-center gap-3 border-b border-[rgb(var(--overlay)/0.08)] px-1 pb-2.5">
                      <PlanGroupLabel status={group.id} label={t(group.labelKey)} />
                      <span className="font-mono text-[11.5px] font-semibold text-ink-100">{group.plans.length}</span>
                    </div>
                    {group.plans.map((plan) => {
                      const stats = statsById.get(plan.id)!
                      const expanded = expandedId === plan.id
                      return (
                        <article
                          key={plan.id}
                          onClick={() => navigate(`/app/plans/${plan.id}`)}
                          className={['cursor-pointer border-b border-[rgb(var(--overlay)/0.07)] py-4', needsAttention(plan, stats, group.id) ? 'shadow-[inset_2px_0_0_0_var(--color-accent)]' : ''].join(' ')}
                        >
                          <div className="flex items-center gap-2 px-2">
                            <button type="button" onClick={(event) => { event.stopPropagation(); setExpandedId(expanded ? null : plan.id) }} aria-expanded={expanded} aria-label={`${t(expanded ? 'plans.table.collapse' : 'plans.table.expand')}: ${plan.title}`} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-ink-100">
                              <ChevronRight size={14} className={['transition-transform', expanded ? 'rotate-90' : ''].join(' ')} />
                            </button>
                            <TickerLogo symbol={plan.symbol} size={20} />
                            <span className="font-mono text-[12px] font-medium text-ink-50">{plan.symbol}</span>
                            <span className="ml-auto"><DirectionText narrative={plan.narrative} t={t} /></span>
                            <button type="button" onClick={(event) => { event.stopPropagation(); editPlan(plan) }} aria-label={`${t('common.edit')}: ${plan.title}`} className="flex h-8 w-8 items-center justify-center rounded-md text-ink-100 hover:bg-[rgb(var(--overlay)/0.06)] hover:text-ink-50" disabled={isReadonlyDemo()}>
                              <Pencil size={12.5} strokeWidth={1.75} />
                            </button>
                            <button type="button" onClick={(event) => { event.stopPropagation(); askDelete(plan) }} aria-label={`${t('plans.detail.delete')}: ${plan.title}`} className="flex h-8 w-8 items-center justify-center rounded-md text-ink-100 hover:bg-down/10 hover:text-down" disabled={isReadonlyDemo()}>
                              <Trash2 size={12.5} strokeWidth={1.75} />
                            </button>
                          </div>
                          <button type="button" onClick={(event) => { event.stopPropagation(); void navigate(`/app/plans/${plan.id}`) }} className="mt-3 block w-full truncate px-3 text-left text-[14px] font-medium text-ink-50">{plan.title}</button>
                          <div className="mt-3 grid grid-cols-1 gap-4 px-3 sm:grid-cols-2">
                            <WindowCell plan={plan} status={group.id} locale={locale} t={t} />
                            <OutcomeCell stats={stats} t={t} />
                          </div>
                          <div className="mt-4 grid grid-cols-1 gap-4 border-t border-[rgb(var(--overlay)/0.06)] px-3 pt-3 sm:grid-cols-2">
                            <ReadinessMeter plan={plan} t={t} />
                            <LimitsCell stats={stats} t={t} />
                          </div>
                          {expanded && <div onClick={(event) => event.stopPropagation()}><QuickBrief plan={plan} locale={locale} t={t} onOpen={() => navigate(`/app/plans/${plan.id}`)} onEdit={() => editPlan(plan)} /></div>}
                        </article>
                      )
                    })}
                  </section>
                ))}
              </div>
            </>
          )}
        </motion.div>
      )}

      <PlanFormModal open={formOpen} onClose={() => setFormOpen(false)} onSave={savePlan} editPlan={editing} />
      <ConfirmDialog
        open={deleteTarget != null}
        title={t('plans.delete.title')}
        message={[t('plans.delete.message'), deleteFailed ? t('plans.delete.failed') : ''].filter(Boolean).join(' ')}
        tone="danger"
        busy={deleting}
        onConfirm={() => { void confirmDelete() }}
        onCancel={() => { if (!deleting) { setDeleteTarget(null); setDeleteFailed(false) } }}
      />
    </div>
  )
}
