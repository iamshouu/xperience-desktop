import { isReadonlyDemo } from '../../lib/demoSession'
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowDown,
  ArrowDownRight,
  ArrowUp,
  ArrowUpRight,
  Camera,
  ChevronRight,
  LayoutGrid,
  Link2,
  Maximize2,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Rows3,
  Star,
  StickyNote,
  Table2,
  Trash2,
  Unlink,
  X,
} from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import AddTradeModal from '../../components/AddTradeModal'
import AccountEditModal from '../../components/AccountEditModal'
import EmptyInscription from '../../components/EmptyInscription'
import ConfirmDialog from '../../components/ConfirmDialog'
import TickerLogo from '../../components/TickerLogo'
import QuickMenu from '../../components/QuickMenu'
import SectionHeader from '../../components/SectionHeader'
import { useTradesQuery } from '../../hooks/useTrades'
import {
  deleteTrade,
  updateTrade,
  linkTrades,
  unlinkTrades,
  realizedR,
  realizedPnl,
  realizedPct,
  holdDays,
  SESSION_LABELS,
  type ComputedTrade,
  type Trade,
  type TradeResult,
  type TradeSession,
  type TradeSide,
  type TradeStatus,
} from '../../lib/trades'
import { useProfile } from '../../hooks/useProfile'
import { formatMoney, type Currency } from '../../lib/profile'
import { useTradePrefs } from '../../hooks/useTradePrefs'
import { useAccounts } from '../../hooks/useAccounts'
import { useActiveAccount } from '../../hooks/useActiveAccount'
import { useT } from '../../hooks/useT'
import { isAccountOpenForTrading } from '../../lib/accounts'
import { localeOf } from '../../lib/i18n'
import { PeriodControl, computeRange, type PeriodId } from './DashboardSection'
import type { DateRange } from '../../hooks/useDashboardData'

/* Side and status are independent dimensions (long+closed is a valid combo);
 * the old toolbar squashed them into one single-select list. */
type SideFilter = TradeSide | null
type StatusFilter = TradeStatus | null

const SESSION_FILTERS: { id: TradeSession; key: string }[] = [
  { id: 'asia',      key: 'session.asia'      },
  { id: 'frankfurt', key: 'session.frankfurt' },
  { id: 'london',    key: 'session.london'    },
  { id: 'ny',        key: 'session.ny'        },
  { id: 'off',       key: 'session.off'       },
]

const SESSION_ORDER: Record<TradeSession, number> = { asia: 0, frankfurt: 1, london: 2, ny: 3, off: 4 }

type SortField =
  | 'date'
  | 'account'
  | 'symbol'
  | 'side'
  | 'session'
  | 'result'
  | 'setup'
  | 'risk'
  | 'entry'
  | 'exit'
  | 'rr'
  | 'pnl'
  | 'pct'
type SortDir = 'asc' | 'desc'

const SORT_KEYS: Record<SortField, string> = {
  date:    'trades.col.date',
  account: 'trades.col.account',
  symbol:  'trades.col.symbol',
  side:    'trades.col.side',
  session: 'trades.col.session',
  result:  'trades.col.result',
  setup:   'trades.col.setup',
  risk:    'trades.col.risk',
  entry:   'trades.col.entry',
  exit:    'trades.col.exit',
  rr:      'trades.col.rr',
  pnl:     'trades.col.pnl',
  pct:     'trades.col.pnl',
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
function fmtDate(iso: string) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`
}
function monthKey(iso: string) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
function monthLabel(iso: string, locale: string) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  const label = d.toLocaleDateString(locale, { month: 'long', year: 'numeric' })
  return `${label.charAt(0).toUpperCase()}${label.slice(1)}`
}

/* Compact signed R-magnitude bar: centre axis, green to the right, red to the
 * left, capped at ±3R so outliers don't blow the scale. */
function RBar({ r }: { r: number }) {
  const frac = Math.min(Math.abs(r) / 3, 1)
  const w = Math.max(2, Math.round(frac * 25))
  return (
    <span
      aria-hidden
      className="relative inline-block h-[5px] w-[54px] shrink-0 overflow-hidden rounded-[2px] bg-[rgb(var(--overlay)/0.07)]"
    >
      <span className="absolute inset-y-0 left-1/2 w-px bg-[rgb(var(--overlay)/0.25)]" />
      <span
        className={[
          'absolute inset-y-0',
          r === 0
            ? 'left-1/2 bg-[rgb(var(--overlay)/0.35)]'
            : r > 0
              ? 'left-1/2 rounded-r-[2px] bg-up'
              : 'right-1/2 rounded-l-[2px] bg-down',
        ].join(' ')}
        style={{ width: r === 0 ? 2 : w }}
      />
    </span>
  )
}

function formatDateChip(dateKey: string): string {
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const [y, m, d] = dateKey.split('-').map((v) => parseInt(v, 10))
  const today = new Date()
  if (
    today.getFullYear() === y &&
    today.getMonth() + 1 === m &&
    today.getDate() === d
  ) {
    return 'сегодня'
  }
  return `${d} ${MONTHS[m - 1] ?? ''}`
}

function pnlOf(t: ComputedTrade, capital: number): number | null {
  return realizedPnl(t, capital)
}

// One setup taken across accounts collapses into a single journal row.
type TradeUnit =
  | { type: 'single'; t: ComputedTrade }
  | { type: 'group'; linkId: string; members: ComputedTrade[] }

function buildUnits(trades: ComputedTrade[]): TradeUnit[] {
  const units: TradeUnit[] = []
  const idx = new Map<string, number>()
  for (const t of trades) {
    if (t.linkId) {
      const gi = idx.get(t.linkId)
      if (gi == null) {
        idx.set(t.linkId, units.length)
        units.push({ type: 'group', linkId: t.linkId, members: [t] })
      } else {
        ;(units[gi] as { members: ComputedTrade[] }).members.push(t)
      }
    } else {
      units.push({ type: 'single', t })
    }
  }
  // A "group" with only one visible member is just a normal single row.
  return units.map((u) =>
    u.type === 'group' && u.members.length === 1 ? { type: 'single' as const, t: u.members[0] } : u,
  )
}

function Dash() {
  return <span className="text-ink-100">—</span>
}

function BulkActionBar({
  count,
  accounts,
  onAssignAccount,
  onLink,
  onUnlink,
  canLink,
  canUnlink,
  onDelete,
  onClear,
}: {
  count: number
  accounts: { id: string; name: string }[]
  onAssignAccount: (accountId: string | null) => void
  onLink: () => void
  onUnlink: () => void
  canLink: boolean
  canUnlink: boolean
  onDelete: () => void
  onClear: () => void
}) {
  const { t } = useT()
  return (
    <AnimatePresence>
      {count > 0 && (
        <motion.div
          key="bulk-bar"
          initial={{ opacity: 0, y: 30, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 30, scale: 0.96 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="glass fixed bottom-6 left-1/2 z-[55] flex -translate-x-1/2 items-center gap-3 rounded-2xl px-4 py-3 shadow-[0_24px_80px_-20px_rgba(0,0,0,0.75)]"
        >
          <span className="inline-flex items-center gap-2 rounded-md bg-accent-soft px-2.5 py-1 text-[12px] font-medium text-accent">
            {count}
            <span className="text-[10px] uppercase tracking-widest">{t('bulk.selected')}</span>
          </span>

          {accounts.length > 0 && (
            <QuickMenu<string>
              trigger={
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-[rgb(var(--overlay)/0.08)] px-3 py-1.5 text-[12px] text-ink-100 hover:bg-[rgb(var(--overlay)/0.04)]">
                  {t('bulk.assignAcctFull')}
                </span>
              }
              current={null}
              align="left"
              width={200}
              options={[
                ...accounts.map((a) => ({
                  value: a.id,
                  label: <span className="text-[12px] text-ink-100">{a.name}</span>,
                })),
                {
                  value: '__none',
                  label: <span className="text-[12px] text-ink-100">{t('trades.pill.noAcct')}</span>,
                },
              ]}
              onSelect={(v) => onAssignAccount(v === '__none' ? null : v)} disabled={isReadonlyDemo()}
            />
          )}

          {canUnlink ? (
            <button
              type="button"
              onClick={onUnlink}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[rgb(var(--overlay)/0.08)] px-3 py-1.5 text-[12px] text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.04)]" disabled={isReadonlyDemo()}
            >
              <Unlink size={12} strokeWidth={1.75} /> {t('bulk.unlink')}
            </button>
          ) : (
            <button
              type="button"
              onClick={onLink}
              disabled={isReadonlyDemo() || (!canLink)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[rgb(var(--overlay)/0.08)] px-3 py-1.5 text-[12px] text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.04)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Link2 size={12} strokeWidth={1.75} /> {t('bulk.link')}
            </button>
          )}

          <button
            type="button"
            onClick={onDelete}
            className="inline-flex items-center gap-1.5 rounded-lg border border-down/30 bg-down/15 px-3 py-1.5 text-[12px] text-down transition-colors hover:bg-down/25" disabled={isReadonlyDemo()}
          >
            <Trash2 size={12} strokeWidth={1.75} /> {t('common.delete')}
          </button>

          <button
            type="button"
            onClick={onClear}
            className="flex h-7 w-7 items-center justify-center rounded-md text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.05)] hover:text-ink-50"
            aria-label={t('bulk.clearSelection')}
            title={t('bulk.clearSelection')}
          >
            <X size={14} />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}


function MonthGroupHeader({
  label,
  pctSum,
  hasPct,
  wins,
  losses,
  tradeCount,
}: {
  label: string
  pctSum: number
  hasPct: boolean
  wins: number
  losses: number
  tradeCount: number
}) {
  const { t } = useT()
  const decided = wins + losses
  const pctTone = pctSum > 0 ? 'text-up' : pctSum < 0 ? 'text-down' : 'text-ink-100'

  return (
    <div className="flex w-full min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
      <span className="relative shrink-0 pl-3.5 text-[13px] font-semibold uppercase tracking-[0.18em] text-ink-50 sm:text-[14px]">
        <span
          aria-hidden
          className="absolute left-0 top-1/2 h-[13px] w-[2px] -translate-y-1/2 bg-[rgb(var(--overlay)/0.34)]"
        />
        {label}
      </span>
      {hasPct && (
        <span className={['shrink-0 font-mono text-[15.5px] font-bold leading-none tracking-[-0.025em] tabular-nums sm:text-[16px]', pctTone].join(' ')}>
          {pctSum > 0 ? '+' : pctSum < 0 ? '−' : ''}
          {Math.abs(pctSum).toFixed(2)}%
        </span>
      )}
      {decided > 0 && (
        <span className="hidden shrink-0 font-mono text-[10.5px] font-medium tabular-nums text-ink-100 sm:inline">
          WR {Math.round((wins / decided) * 100)}%
        </span>
      )}
      <span aria-hidden className="hidden h-px min-w-8 flex-1 bg-[rgb(var(--overlay)/0.10)] sm:block" />
      <span className="ml-auto shrink-0 font-mono text-[12px] font-semibold tabular-nums text-ink-50">
        {tradeCount} {t('dash.tradeMany')}
      </span>
    </div>
  )
}

function ResultPill({
  status,
  result,
}: {
  status: TradeStatus
  result: TradeResult | null
}) {
  const { t } = useT()
  const statusBase =
    'inline-flex items-center justify-center rounded-md px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-[0.12em]'
  if (status === 'open') {
    return (
      <span className="inline-flex items-center justify-center whitespace-nowrap text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-100">
        {t('trades.pill.inProgress')}
      </span>
    )
  }
  if (status === 'skipped') {
    return (
      <span className={[statusBase, 'border border-[rgb(var(--overlay)/0.14)] bg-[rgb(var(--overlay)/0.04)] text-ink-100'].join(' ')}>
        {t('trades.pill.skipped')}
      </span>
    )
  }
  const resultBase =
    'inline-flex min-w-[44px] items-center justify-center whitespace-nowrap text-[10.5px] font-semibold uppercase tracking-[0.12em]'
  const strictResult = (label: string, tone: string) => (
    <span className={[resultBase, tone].join(' ')}>{label}</span>
  )
  if (result === 'win') return strictResult(t('trd.result.win'), 'text-up')
  if (result === 'lose') return strictResult(t('trd.result.lose'), 'text-down')
  if (result === 'be') return strictResult('B/E', 'text-be')
  return <Dash />
}

function SidePill({ side }: { side: TradeSide }) {
  const { t } = useT()
  return (
    <span className="inline-flex items-center gap-2">
      <span
        className={[
          'flex h-6 w-6 items-center justify-center rounded-md',
          side === 'long' ? 'bg-up/10 text-up' : 'bg-down/10 text-down',
        ].join(' ')}
      >
        {side === 'long' ? (
          <ArrowUpRight size={14} strokeWidth={2} />
        ) : (
          <ArrowDownRight size={14} strokeWidth={2} />
        )}
      </span>
      <span
        className={[
          'text-[12.5px] font-medium',
          side === 'long' ? 'text-up' : 'text-down',
        ].join(' ')}
      >
        {side === 'long' ? t('trd.side.long') : t('trd.side.short')}
      </span>
    </span>
  )
}

function SessionPill({ session }: { session: TradeSession }) {
  return (
    <span className="inline-flex items-center whitespace-nowrap text-[12px] text-ink-100">
      {SESSION_LABELS[session]}
    </span>
  )
}

function pctOf(t: ComputedTrade): number | null {
  return realizedPct(t)
}

function FilterToggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!value)}
      className="flex w-full items-center justify-between gap-3 rounded-lg px-1 py-1.5 text-left transition-colors hover:bg-[rgb(var(--overlay)/0.03)]"
    >
      <span className="text-[12.5px] text-ink-100">{label}</span>
      <span
        className={['relative h-4 w-7 shrink-0 rounded-full transition-colors', value ? 'bg-accent' : 'bg-[rgb(var(--overlay)/0.14)]'].join(' ')}
      >
        <span
          className={['absolute top-0.5 h-3 w-3 rounded-full bg-white transition-transform', value ? 'left-0.5 translate-x-3' : 'left-0.5'].join(' ')}
        />
      </span>
    </button>
  )
}

/* ── Command bar pieces ─────────────────────────────────────────────────────
   The toolbar reads like a query line: period ticks, then every active filter
   as a removable mono token, then a dashed «+ filter» slot opening one menu
   with all dimensions. Search lives behind an icon (or the `/` key) and its
   query becomes a token too. */

function Tok({ label, onClear, onBody }: { label: string; onClear: () => void; onBody?: () => void }) {
  const { t } = useT()
  return (
    <span className="inline-flex items-stretch overflow-hidden rounded-md border border-[rgb(var(--overlay)/0.14)] bg-[rgb(var(--overlay)/0.04)] font-mono text-[10px] uppercase tracking-[0.08em] text-ink-100">
      <button
        type="button"
        onClick={onBody}
        disabled={!onBody}
        className="px-2 py-1 transition-colors enabled:hover:bg-[rgb(var(--overlay)/0.06)] enabled:hover:text-ink-50"
      >
        {label}
      </button>
      <button
        type="button"
        onClick={onClear}
        aria-label={t('trades.flt.reset')}
        className="flex items-center border-l border-[rgb(var(--overlay)/0.1)] px-1.5 transition-colors hover:bg-down/15 hover:text-down"
      >
        <X size={10} />
      </button>
    </span>
  )
}

function PickRow<T extends string>({
  label,
  options,
  value,
  onPick,
  className = '',
}: {
  label: string
  options: { id: T; label: string }[]
  value: T | null
  onPick: (v: T | null) => void
  className?: string
}) {
  return (
    <div className={className}>
      <div className="mb-1.5 font-mono text-[9.5px] uppercase tracking-[0.16em] text-ink-100">{label}</div>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => {
          const active = value === o.id
          return (
            <button
              key={o.id}
              type="button"
              onClick={() => onPick(active ? null : o.id)}
              className={[
                'rounded-md px-3 py-1 text-[11.5px] transition-colors',
                active ? 'bg-ink-50 text-ink-950' : 'bg-[rgb(var(--overlay)/0.04)] text-ink-100 hover:bg-[rgb(var(--overlay)/0.07)]',
              ].join(' ')}
            >
              {o.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function FilterMenu({
  open,
  onClose,
  side,
  onSide,
  status,
  onStatus,
  result,
  onResult,
  session,
  onSession,
  withShots,
  onWithShots,
  favOnly,
  onFavOnly,
  onReset,
}: {
  open: boolean
  onClose: () => void
  side: SideFilter
  onSide: (v: SideFilter) => void
  status: StatusFilter
  onStatus: (v: StatusFilter) => void
  result: TradeResult | 'all'
  onResult: (v: TradeResult | 'all') => void
  session: TradeSession | null
  onSession: (v: TradeSession | null) => void
  withShots: boolean
  onWithShots: (v: boolean) => void
  favOnly: boolean
  onFavOnly: (v: boolean) => void
  onReset: () => void
}) {
  const { t } = useT()
  return (
    <AnimatePresence>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={onClose} />
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="glass absolute left-0 top-full z-50 mt-2 w-[340px] max-w-[calc(100vw-2rem)] rounded-xl p-4 shadow-[0_20px_60px_-20px_rgba(0,0,0,0.7)]"
          >
            <PickRow<TradeSide>
              label={t('trades.tok.side')}
              options={[
                { id: 'long', label: t('trades.filter.long') },
                { id: 'short', label: t('trades.filter.short') },
              ]}
              value={side}
              onPick={onSide}
            />
            <PickRow<TradeStatus>
              className="mt-3.5"
              label={t('trades.tok.status')}
              options={[
                { id: 'closed', label: t('trades.filter.closed') },
                { id: 'open', label: t('trades.filter.open') },
                { id: 'skipped', label: t('trades.filter.skipped') },
              ]}
              value={status}
              onPick={onStatus}
            />
            <PickRow<TradeResult>
              className="mt-3.5"
              label={t('trades.flt.result')}
              options={[
                { id: 'win', label: t('trd.result.win') },
                { id: 'lose', label: t('trd.result.lose') },
                { id: 'be', label: t('trd.result.be') },
              ]}
              value={result === 'all' ? null : result}
              onPick={(v) => onResult(v ?? 'all')}
            />
            <PickRow<TradeSession>
              className="mt-3.5"
              label={t('session.label')}
              options={SESSION_FILTERS.map((s) => ({ id: s.id, label: t(s.key) }))}
              value={session}
              onPick={onSession}
            />
            <div className="mt-4 space-y-1 border-t border-[rgb(var(--overlay)/0.08)] pt-3">
              <FilterToggle label={t('trades.flt.withShots')} value={withShots} onChange={onWithShots} />
              <FilterToggle label={t('trades.flt.favOnly')} value={favOnly} onChange={onFavOnly} />
            </div>
            <button
              type="button"
              onClick={() => { onReset(); onClose() }}
              className="mt-4 w-full rounded-lg border border-[rgb(var(--overlay)/0.08)] py-2 text-[11.5px] text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.04)] hover:text-ink-50"
            >
              {t('trades.flt.reset')}
            </button>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}

function SearchFlyout({
  open,
  onOpenChange,
  query,
  onChange,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  query: string
  onChange: (q: string) => void
}) {
  const { t } = useT()
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return
      const el = e.target as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return
      e.preventDefault()
      onOpenChange(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onOpenChange])

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  return (
    <div className="flex items-center">
      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            key="input"
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 200, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => onChange(e.target.value)}
              onBlur={() => onOpenChange(false)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') { onChange(''); onOpenChange(false) }
                if (e.key === 'Enter') onOpenChange(false)
              }}
              placeholder={t('trades.search.placeholder')}
              className="w-[200px] rounded-lg border border-[rgb(var(--overlay)/0.12)] bg-[rgb(var(--overlay)/0.04)] px-2.5 py-1.5 font-mono text-[11.5px] text-ink-50 placeholder:text-ink-400 focus:border-accent-dim focus:outline-none"
            />
          </motion.div>
        ) : (
          <button
            key="icon"
            type="button"
            onClick={() => onOpenChange(true)}
            title={t('trades.search.hint')}
            aria-label={t('trades.search.hint')}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[rgb(var(--overlay)/0.1)] text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.04)] hover:text-ink-50"
          >
            <Search size={14} />
          </button>
        )}
      </AnimatePresence>
    </div>
  )
}

type ViewMode = 'table' | 'card' | 'inline'
const INITIAL_VISIBLE_TRADE_UNITS = 20
const VISIBLE_TRADE_UNITS_STEP = 20
const VIEW_MODE_KEY = 'x-perience.trades-view'
function readViewMode(): ViewMode {
  try {
    const v = localStorage.getItem(VIEW_MODE_KEY)
    if (v === 'table' || v === 'card' || v === 'inline') return v
  } catch {
    // storage unavailable (private mode / quota) — non-critical
  }
  return typeof window !== 'undefined' && window.innerWidth < 768 ? 'card' : 'table'
}

/* ── Filter memory ──────────────────────────────────────────────────────────
   Opening a trade's detail page unmounts the whole list, which would otherwise
   reset every active filter on the way back. We keep the last filter set in
   module memory so it survives navigating into a trade and back, without
   cluttering the URL. Session-scoped on purpose — a full page reload starts
   fresh. */
type FiltersSnapshot = {
  side: SideFilter
  status: StatusFilter
  sessionFilter: TradeSession | null
  dateFilter: string | null
  query: string
  period: PeriodId
  customRange: DateRange | null
  resultFilter: TradeResult | 'all'
  favOnly: boolean
  withShots: boolean
}
const FILTERS_KEY = 'x-perience.trades-filters'
function readSavedFilters(): Partial<FiltersSnapshot> {
  if (isReadonlyDemo()) return {}
  try {
    const raw = localStorage.getItem(FILTERS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FiltersSnapshot> & { filter?: string }
      // Legacy shape: one single-select `filter` that mixed side and status.
      if (parsed.filter && parsed.side === undefined && parsed.status === undefined) {
        if (parsed.filter === 'long' || parsed.filter === 'short') parsed.side = parsed.filter
        if (parsed.filter === 'closed' || parsed.filter === 'open' || parsed.filter === 'skipped')
          parsed.status = parsed.filter
      }
      return parsed
    }
  } catch {
    /* ignore */
  }
  return {}
}

export default function TradesSection() {
  const { trades, loading, error } = useTradesQuery()
  const navigate = useNavigate()
  const [profile] = useProfile()
  const [prefs] = useTradePrefs()
  const accounts = useAccounts()
  const tradableAccounts = useMemo(
    () => accounts.filter(isAccountOpenForTrading),
    [accounts],
  )
  const { t, lang } = useT()
  const accountById = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts],
  )
  const showAccount = accounts.length > 0
  const capitalForTrade = useCallback((t: ComputedTrade): number => {
    if (t.accountId) {
      const a = accountById.get(t.accountId)
      if (a) return a.capital
    }
    return profile.capital
  }, [accountById, profile.capital])
  const showPnl =
    (prefs.entry && prefs.exit && prefs.size) ||
    (prefs.rr && prefs.riskPct)
  const showPct = prefs.rr && prefs.riskPct
  const savedFilters = useMemo(() => readSavedFilters(), [])
  const [sideFilter, setSideFilter] = useState<SideFilter>(() => savedFilters.side ?? null)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(() => savedFilters.status ?? null)
  const [sessionFilter, setSessionFilter] = useState<TradeSession | null>(() => savedFilters.sessionFilter ?? null)
  const [dateFilter, setDateFilter] = useState<string | null>(() => savedFilters.dateFilter ?? null)
  const [query, setQuery] = useState(() => savedFilters.query ?? '')
  const [searchParams, setSearchParams] = useSearchParams()

  const [period, setPeriod] = useState<PeriodId>(() => savedFilters.period ?? 'all')
  const [customRange, setCustomRange] = useState<DateRange | null>(() => savedFilters.customRange ?? null)

  const [filterMenuOpen, setFilterMenuOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [resultFilter, setResultFilter] = useState<TradeResult | 'all'>(() => savedFilters.resultFilter ?? 'all')
  const [favOnly, setFavOnly] = useState(() => savedFilters.favOnly ?? false)
  const [withShots, setWithShots] = useState(() => savedFilters.withShots ?? false)

  // Persist active filters (localStorage) so they stick until the user turns
  // them off — survives opening a trade and returning, full reloads, tab close
  // and browser restarts. Cleared only by the reset button / switching a filter
  // back to its default.
  useEffect(() => {
    if (isReadonlyDemo()) return
    try {
      localStorage.setItem(
        FILTERS_KEY,
        JSON.stringify({ side: sideFilter, status: statusFilter, sessionFilter, dateFilter, query, period, customRange, resultFilter, favOnly, withShots }),
      )
    } catch {
      /* ignore */
    }
  }, [sideFilter, statusFilter, sessionFilter, dateFilter, query, period, customRange, resultFilter, favOnly, withShots])

  const resetAllFilters = () => {
    setSideFilter(null)
    setStatusFilter(null)
    setQuery('')
    setSessionFilter(null)
    setResultFilter('all')
    setFavOnly(false)
    setWithShots(false)
    setPeriod('all')
    setCustomRange(null)
    setDateFilter(null)
    const next = new URLSearchParams(searchParams)
    next.delete('date')
    next.delete('session')
    next.delete('status')
    next.delete('symbol')
    setSearchParams(next, { replace: true })
  }

  const [activeAccountId, setActiveAccountId] = useActiveAccount()
  const activeAccount = activeAccountId ? accounts.find((account) => account.id === activeAccountId) : null
  const accountScoped = activeAccount != null && isAccountOpenForTrading(activeAccount)
  const scopedTrades = useMemo(
    () => (accountScoped ? trades.filter((t) => t.accountId === activeAccountId) : trades),
    [trades, accountScoped, activeAccountId],
  )

  useEffect(() => {
    const sessionFromUrl = searchParams.get('session') as TradeSession | null
    if (sessionFromUrl && ['asia', 'frankfurt', 'london', 'ny', 'off'].includes(sessionFromUrl)) {
      setSessionFilter(sessionFromUrl)
    }
    const statusFromUrl = searchParams.get('status')
    if (statusFromUrl === 'open' || statusFromUrl === 'closed') {
      setStatusFilter(statusFromUrl)
    }
    const symbolFromUrl = searchParams.get('symbol')
    if (symbolFromUrl) {
      setQuery(symbolFromUrl)
    }
    const dateFromUrl = searchParams.get('date')
    if (dateFromUrl && /^\d{4}-\d{2}-\d{2}$/.test(dateFromUrl)) {
      setDateFilter(dateFromUrl)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const clearDateFilter = () => {
    setDateFilter(null)
    const next = new URLSearchParams(searchParams)
    next.delete('date')
    setSearchParams(next, { replace: true })
  }

  const applySessionFilter = (s: TradeSession | null) => {
    setSessionFilter(s)
    const next = new URLSearchParams(searchParams)
    if (s) next.set('session', s)
    else next.delete('session')
    setSearchParams(next, { replace: true })
  }
  const [addOpen, setAddOpen] = useState(false)
  const [needAccountOpen, setNeedAccountOpen] = useState(false)
  const [createAccountOpen, setCreateAccountOpen] = useState(false)
  const firstStepAction = searchParams.get('first-step')

  useEffect(() => {
    if (isReadonlyDemo() || firstStepAction !== 'new-trade' || accounts.length === 0) return
    const frame = window.requestAnimationFrame(() => {
      setAddOpen(true)
      const next = new URLSearchParams(searchParams)
      next.delete('first-step')
      setSearchParams(next, { replace: true })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [accounts.length, firstStepAction, searchParams, setSearchParams])

  const requestAddTrade = () => {
    if (accounts.length === 0) setNeedAccountOpen(true)
    else setAddOpen(true)
  }
  const [editing, setEditing] = useState<Trade | null>(null)
  const [confirmDeleteTrade, setConfirmDeleteTrade] = useState<Trade | null>(null)
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [sortBy, setSortBy] = useState<SortField>('date')
  const [viewMode, setViewModeState] = useState<ViewMode>(readViewMode)
  const setViewMode = (m: ViewMode) => {
    setViewModeState(m)
    if (!isReadonlyDemo()) try { localStorage.setItem(VIEW_MODE_KEY, m) } catch { /* storage unavailable */ }
  }
  const [sortDir, setSortDir] = useState<SortDir>('desc')

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  const clearSelection = () => setSelectedIds(new Set())

  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set())
  const toggleGroup = (linkId: string) =>
    setExpandedGroups((prev) => {
      const next = new Set(prev)
      if (next.has(linkId)) next.delete(linkId)
      else next.add(linkId)
      return next
    })
  // Combined, allocation-weighted result for a linked group: ΣP&L ÷ Σcapital.
  const groupAgg = (members: ComputedTrade[]) => {
    let pnl = 0
    let cap = 0
    let hasPnl = false
    for (const m of members) {
      const c = capitalForTrade(m)
      cap += c
      const p = pnlOf(m, c)
      if (p != null) {
        pnl += p
        hasPnl = true
      }
    }
    return {
      pnl: hasPnl ? pnl : null,
      pct: hasPnl && cap > 0 ? (pnl / cap) * 100 : null,
      cap,
      count: members.length,
    }
  }
  const selectedTrades = useMemo(() => trades.filter((t) => selectedIds.has(t.id)), [trades, selectedIds])
  const canLink = selectedIds.size >= 2
  const canUnlink = selectedTrades.some((t) => !!t.linkId)
  const handleLinkSelected = () => { void linkTrades([...selectedIds]); clearSelection() }
  const handleUnlinkSelected = () => { void unlinkTrades([...selectedIds]); clearSelection() }

  const modalOpen = addOpen || editing !== null
  const closeModal = () => {
    setAddOpen(false)
    setEditing(null)
  }

  const toggleSort = (field: SortField) => {
    if (sortBy === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortBy(field)
      setSortDir('desc')
    }
  }
  const isDefaultSort = sortBy === 'date' && sortDir === 'desc'
  const resetSort = () => {
    setSortBy('date')
    setSortDir('desc')
  }

  const filtered = useMemo(() => {
    const q = query.trim().toUpperCase()
    const range = computeRange(period, customRange)
    return scopedTrades.filter((t) => {
      if (sideFilter && t.side !== sideFilter) return false
      if (statusFilter && t.status !== statusFilter) return false
      if (sessionFilter && t.session !== sessionFilter) return false
      if (dateFilter && t.date !== dateFilter) return false
      if (range && (t.date < range.from || t.date > range.to)) return false
      if (resultFilter !== 'all' && t.effectiveResult !== resultFilter) return false
      if (favOnly && !t.favourite) return false
      if (withShots && !(t.screenshots && t.screenshots.length > 0)) return false
      if (q) {
        const inSymbol = t.symbol.toUpperCase().includes(q)
        const inSetup = t.setup.toUpperCase().includes(q)
        if (!inSymbol && !inSetup) return false
      }
      return true
    })
  }, [scopedTrades, sideFilter, statusFilter, sessionFilter, dateFilter, query, period, customRange, resultFilter, favOnly, withShots])

  const tradeNumbers = useMemo(() => {
    // Per-month numbering: each calendar month restarts at 1, ordered by trade
    // date (so adding historical trades "backwards" doesn't scramble the count).
    const byMonth = new Map<string, ComputedTrade[]>()
    for (const t of trades) {
      const k = monthKey(t.date)
      const arr = byMonth.get(k)
      if (arr) arr.push(t)
      else byMonth.set(k, [t])
    }
    const map = new Map<string, number>()
    for (const arr of byMonth.values()) {
      arr.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.createdAt - b.createdAt))
      arr.forEach((t, i) => map.set(t.id, i + 1))
    }
    return map
  }, [trades])

  const sorted = useMemo(() => {
    const arr = [...filtered]
    const cmp = (a: ComputedTrade, b: ComputedTrade) => {
      const getValue = (t: ComputedTrade): number | string | null => {
        switch (sortBy) {
          case 'date':    return new Date(t.date).getTime() || 0
          case 'account': return accountById.get(t.accountId ?? '')?.name ?? ''
          case 'symbol':  return t.symbol
          case 'side':    return t.side
          case 'session': return t.session ? SESSION_ORDER[t.session] : null
          case 'result':  return t.effectiveResult ?? ''
          case 'setup':   return t.setup
          case 'risk':    return t.riskPct
          case 'entry':   return t.entry
          case 'exit':    return t.exit
          case 'rr':      return t.status === 'closed' ? realizedR(t) : (t.rr ?? null)
          case 'pnl':     return pnlOf(t, capitalForTrade(t))
          case 'pct':     return pctOf(t)
          default:        return null
        }
      }
      const av = getValue(a)
      const bv = getValue(b)
      if (av == null && bv == null) return 0
      if (av == null) return 1
      if (bv == null) return -1
      if (av < bv) return sortDir === 'asc' ? -1 : 1
      if (av > bv) return sortDir === 'asc' ? 1 : -1
      return 0
    }
    arr.sort(cmp)
    return arr
  }, [filtered, sortBy, sortDir, accountById, capitalForTrade])

  const monthGroups = useMemo(() => {
    type Group = {
      key: string
      label: string
      pctSum: number
      hasPct: boolean
      wins: number
      losses: number
      trades: ComputedTrade[]
    }
    const locale = localeOf(lang)
    const byMonth = new Map<string, Group>()
    for (const t of sorted) {
      const key = monthKey(t.date)
      let group = byMonth.get(key)
      if (!group) {
        group = {
          key,
          label: monthLabel(t.date, locale),
          pctSum: 0,
          hasPct: false,
          wins: 0,
          losses: 0,
          trades: [],
        }
        byMonth.set(key, group)
      }
      group.trades.push(t)
      if (t.effectiveResult === 'win') group.wins++
      else if (t.effectiveResult === 'lose') group.losses++
      const pc = pctOf(t)
      if (t.status === 'closed' && pc != null) {
        group.pctSum += pc
        group.hasPct = true
      }
    }
    const groups = [...byMonth.values()]
    const monthDirection = sortBy === 'date' && sortDir === 'asc' ? 1 : -1
    groups.sort((a, b) => a.key.localeCompare(b.key) * monthDirection)
    return groups
  }, [sorted, sortBy, sortDir, lang])

  const tradeWindowKey = useMemo(
    () => JSON.stringify([
      accountScoped ? activeAccountId : null,
      sideFilter,
      statusFilter,
      sessionFilter,
      dateFilter,
      query.trim(),
      period,
      customRange?.from ?? null,
      customRange?.to ?? null,
      resultFilter,
      favOnly,
      withShots,
      sortBy,
      sortDir,
    ]),
    [
      accountScoped,
      activeAccountId,
      sideFilter,
      statusFilter,
      sessionFilter,
      dateFilter,
      query,
      period,
      customRange,
      resultFilter,
      favOnly,
      withShots,
      sortBy,
      sortDir,
    ],
  )
  const [tradeWindow, setTradeWindow] = useState({
    key: '',
    count: INITIAL_VISIBLE_TRADE_UNITS,
  })
  const visibleTradeUnitCount = tradeWindow.key === tradeWindowKey
    ? tradeWindow.count
    : INITIAL_VISIBLE_TRADE_UNITS

  const monthGroupsWithUnits = useMemo(
    () => monthGroups.map((group) => ({
      ...group,
      units: buildUnits(group.trades),
    })),
    [monthGroups],
  )
  const totalTradeUnits = useMemo(
    () => monthGroupsWithUnits.reduce((total, group) => total + group.units.length, 0),
    [monthGroupsWithUnits],
  )
  const visibleMonthGroups = useMemo(() => {
    let remaining = visibleTradeUnitCount
    return monthGroupsWithUnits.flatMap((group) => {
      if (remaining <= 0) return []
      const visibleUnits = group.units.slice(0, remaining)
      remaining -= visibleUnits.length
      return visibleUnits.length > 0 ? [{ ...group, visibleUnits }] : []
    })
  }, [monthGroupsWithUnits, visibleTradeUnitCount])

  const loadMoreTrades = () => {
    setTradeWindow((current) => ({
      key: tradeWindowKey,
      count: Math.min(
        totalTradeUnits,
        (current.key === tradeWindowKey ? current.count : INITIAL_VISIBLE_TRADE_UNITS) + VISIBLE_TRADE_UNITS_STEP,
      ),
    }))
  }

  const stats = useMemo(() => {
    let wins = 0, losses = 0, breakevens = 0, skipped = 0
    let pnlSum = 0, hasPnl = false
    let pctSum = 0, hasPct = false
    let rrSum = 0, rrCount = 0
    for (const t of sorted) {
      if (t.status === 'skipped') skipped++
      if (t.effectiveResult === 'win') wins++
      if (t.effectiveResult === 'lose') losses++
      if (t.effectiveResult === 'be') breakevens++
      const p = pnlOf(t, capitalForTrade(t))
      if (t.status === 'closed' && p != null) {
        pnlSum += p
        hasPnl = true
      }
      const pc = pctOf(t)
      if (t.status === 'closed' && pc != null) {
        pctSum += pc
        hasPct = true
      }
      if (t.status === 'closed' && t.effectiveResult != null) {
        rrSum += realizedR(t)
        rrCount++
      }
    }
    const closed = wins + losses
    return {
      total: sorted.length - skipped,
      wins, losses, breakevens, skipped,
      winRate: closed > 0 ? (wins / closed) * 100 : null,
      avgRr:   rrCount > 0 ? rrSum / rrCount : null,
      pnlSum,  hasPnl,
      pctSum,  hasPct,
    }
  }, [sorted, capitalForTrade])

  return (
    <div className="-mx-4 sm:-mx-8 lg:-mx-12 2xl:-mx-16">
      <div className="mx-4 pt-14 sm:mx-8 lg:mx-12 2xl:mx-16">
        <SectionHeader
          title={t('nav.trades')}
          actions={(
            <button
              onClick={requestAddTrade}
              className="inline-flex items-center gap-2 rounded-lg bg-ink-50 px-4 py-2 text-[12.5px] font-medium text-ink-950 transition-colors hover:bg-white active:scale-[0.98] [[data-theme=light]_&]:hover:bg-ink-50" disabled={isReadonlyDemo()}
            >
              <Plus size={14} /> {t('trades.btn.new')}
            </button>
          )}
        />
      </div>
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
        className="overflow-x-clip rounded-none"
      >
      <div className="border-b border-[rgb(var(--overlay)/0.06)] px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <PeriodControl
            period={period}
            customRange={customRange}
            popoverAlign="left"
            onPick={(p, r) => { setPeriod(p); if (r !== undefined) setCustomRange(r) }}
          />
          <div aria-hidden className="hidden h-4 w-px shrink-0 bg-[rgb(var(--overlay)/0.12)] sm:block" />

          {/* Live query line: every active filter is a removable mono token. */}
          <div className="relative flex min-w-[200px] flex-1 flex-wrap items-center gap-1.5">
            {sideFilter && (
              <Tok label={t(`trades.filter.${sideFilter}`)} onBody={() => setFilterMenuOpen(true)} onClear={() => setSideFilter(null)} />
            )}
            {statusFilter && (
              <Tok label={t(`trades.filter.${statusFilter}`)} onBody={() => setFilterMenuOpen(true)} onClear={() => setStatusFilter(null)} />
            )}
            {resultFilter !== 'all' && (
              <Tok label={t(`trd.result.${resultFilter}`)} onBody={() => setFilterMenuOpen(true)} onClear={() => setResultFilter('all')} />
            )}
            {sessionFilter && (
              <Tok label={t(`session.${sessionFilter}`)} onBody={() => setFilterMenuOpen(true)} onClear={() => applySessionFilter(null)} />
            )}
            {withShots && (
              <Tok label={t('trades.flt.withShots')} onBody={() => setFilterMenuOpen(true)} onClear={() => setWithShots(false)} />
            )}
            {favOnly && (
              <Tok label={`★ ${t('trades.tok.fav')}`} onBody={() => setFilterMenuOpen(true)} onClear={() => setFavOnly(false)} />
            )}
            {dateFilter && (
              <Tok label={formatDateChip(dateFilter)} onClear={clearDateFilter} />
            )}
            {!isDefaultSort && (
              <Tok
                label={`${t('trades.tok.sort')} ${t(SORT_KEYS[sortBy])} ${sortDir === 'asc' ? '↑' : '↓'}`}
                onClear={resetSort}
              />
            )}
            {query.trim() !== '' && !searchOpen && (
              <Tok label={`"${query.trim()}"`} onBody={() => setSearchOpen(true)} onClear={() => setQuery('')} />
            )}
            <button
              type="button"
              onClick={() => setFilterMenuOpen((o) => !o)}
              className={[
                'xp-control inline-flex items-center gap-1 rounded-full border px-3 py-1.5 font-mono text-[11px] transition-colors',
                filterMenuOpen
                  ? 'border-[rgb(var(--overlay)/0.3)] text-ink-50'
                  : 'border-[rgb(var(--overlay)/0.16)] text-ink-100 hover:border-[rgb(var(--overlay)/0.3)] hover:text-ink-50',
              ].join(' ')}
            >
              <Plus size={10} /> {t('trades.tok.add')}
            </button>
            <FilterMenu
              open={filterMenuOpen}
              onClose={() => setFilterMenuOpen(false)}
              side={sideFilter}
              onSide={setSideFilter}
              status={statusFilter}
              onStatus={setStatusFilter}
              result={resultFilter}
              onResult={setResultFilter}
              session={sessionFilter}
              onSession={applySessionFilter}
              withShots={withShots}
              onWithShots={setWithShots}
              favOnly={favOnly}
              onFavOnly={setFavOnly}
              onReset={resetAllFilters}
            />
          </div>

          <div className="ml-auto flex items-center gap-2">
            <SearchFlyout open={searchOpen} onOpenChange={setSearchOpen} query={query} onChange={setQuery} />
            <ViewSwitcher value={viewMode} onChange={setViewMode} />
          </div>
        </div>
      </div>

      <div className="px-4 py-4 lg:py-6">
        {scopedTrades.length === 0 ? (
          error ? (
            <div className="flex flex-col items-center justify-center gap-3 py-20 text-center">
              <div className="text-[13px] text-ink-100">{t('common.loadFailed')}</div>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-lg border border-[rgb(var(--overlay)/0.12)] px-4 py-2 text-[12.5px] text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.05)]"
              >
                {t('common.retry')}
              </button>
            </div>
          ) : loading ? (
            <TradesSkeleton />
          ) : (
            <EmptyState />
          )
        ) : filtered.length === 0 ? (
          <FilteredEmpty onReset={resetAllFilters} />
        ) : (
          <>
            {viewMode === 'table' && (
            <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left [&_tr>th:not(:first-child):not(:last-child)]:pl-2 [&_tr>td:not(:first-child):not(:last-child)]:pl-2">
              <tbody>
                {visibleMonthGroups.map((group, gIdx) => (
                  <Fragment key={group.key}>
                    {group.label && (
                      <tr>
                        <td colSpan={20} className={['pb-3 pl-1 pr-1', gIdx === 0 ? 'pt-1' : 'pt-10'].join(' ')}>
                          <MonthGroupHeader
                            label={group.label}
                            pctSum={group.pctSum}
                            hasPct={group.hasPct}
                            wins={group.wins}
                            losses={group.losses}
                            tradeCount={group.trades.length}
                          />
                        </td>
                      </tr>
                    )}
                    <tr className="border-y border-[rgb(var(--overlay)/0.08)] bg-[rgb(var(--overlay)/0.02)] text-[10px] uppercase tracking-[0.16em] text-ink-100 [&>th]:border-r [&>th]:border-[rgb(var(--overlay)/0.08)] [&>th:last-child]:border-r-0">
                      <th className="py-2 pl-3 pr-4 font-normal">
                        {(() => {
                          const allSelected =
                            group.trades.length > 0 &&
                            group.trades.every((t) => selectedIds.has(t.id))
                          const someSelected = group.trades.some((t) => selectedIds.has(t.id))
                          return (
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedIds((prev) => {
                                  const next = new Set(prev)
                                  if (allSelected) group.trades.forEach((t) => next.delete(t.id))
                                  else group.trades.forEach((t) => next.add(t.id))
                                  return next
                                })
                              }
                              className={[
                                'text-[10px] uppercase tracking-[0.16em] transition-colors',
                                allSelected || someSelected
                                  ? 'text-accent'
                                  : 'text-ink-100 hover:text-ink-100',
                              ].join(' ')}
                            >
                              {t('trades.col.№')}
                            </button>
                          )
                        })()}
                      </th>
                      <SortableTh field="date"   label={t('trades.col.date')}    sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />
                      {showAccount && <SortableTh field="account" label={t('trades.col.account')} sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />}
                      <SortableTh field="symbol" label={t('trades.col.symbol')}  sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />
                      <SortableTh field="side"   label={t('trades.col.side')}    sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />
                      <SortableTh field="session" label={t('trades.col.session')} sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />
                      {prefs.result && <SortableTh field="result" label={t('trades.col.result')}  align="center" sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />}
                      {prefs.riskPct && <SortableTh field="risk"   label={t('trades.col.risk')}    align="left" sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />}
                      {prefs.entry && prefs.exit ? (
                        <SortableTh field="entry" label={`${t('trades.col.entry')} → ${t('trades.col.exit')}`} align="left" sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />
                      ) : (
                        <>
                          {prefs.entry && <SortableTh field="entry" label={t('trades.col.entry')} align="left" sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />}
                          {prefs.exit && <SortableTh field="exit" label={t('trades.col.exit')} align="left" sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />}
                        </>
                      )}
                      {prefs.rr     && <SortableTh field="rr"     label={t('trades.col.rr')}      align="left" sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />}
                      {showPnl      && <SortableTh field="pnl"    label={t('trades.col.pnl')}     align="left" sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />}
                      <th className="w-10 py-2 px-2 font-normal" aria-label={t('trd.col.actions')} />
                    </tr>
                    {(() => {
                  const renderTableRow = (tr: ComputedTrade, nested = false) => {
                  const isClosed = tr.status === 'closed'
                  return (
                    <tr
                      key={tr.id}
                      className={[
                        'group border-b border-[rgb(var(--overlay)/0.06)] text-[14.5px] transition-colors duration-150 hover:bg-[rgb(var(--overlay)/0.035)] [&>td]:border-r [&>td]:border-[rgb(var(--overlay)/0.06)] [&>td:last-child]:border-r-0',
                        nested ? 'bg-[rgb(var(--overlay)/0.015)] [&>td:first-child]:shadow-[inset_2px_0_0_0_var(--color-accent)]' : '',
                        tr.status === 'skipped' ? 'opacity-55' : '',
                        selectedIds.has(tr.id) ? 'bg-accent/[0.10]' : '',
                      ].join(' ')}
                    >
                      <td
                        role="button"
                        tabIndex={0}
                        onClick={() => toggleSelect(tr.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            toggleSelect(tr.id)
                          }
                        }}
                        className={[
                          'cursor-pointer select-none py-2.5 pl-3 pr-4 font-mono text-[13px] transition-colors',
                          selectedIds.has(tr.id)
                            ? 'font-medium text-accent'
                            : 'text-ink-100 hover:text-ink-50 hover:bg-[rgb(var(--overlay)/0.03)]',
                        ].join(' ')}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              void updateTrade(tr.id, { favourite: !tr.favourite })
                            }}
                            onKeyDown={(e) => e.stopPropagation()}
                            aria-label={tr.favourite ? t('trd.fav.remove') : t('trd.fav.add')}
                            title={tr.favourite ? t('trd.fav.remove') : t('trd.fav.add')}
                            className={[
                              'shrink-0 transition-colors',
                              tr.favourite
                                ? 'text-accent'
                                : 'text-ink-100 opacity-0 hover:text-ink-100 focus:opacity-100 group-hover:opacity-100',
                            ].join(' ')} disabled={isReadonlyDemo()}
                          >
                            <Star size={15} strokeWidth={1.75} className={tr.favourite ? 'fill-current' : ''} />
                          </button>
                          <span>#{tradeNumbers.get(tr.id) ?? '?'}</span>
                        </span>
                      </td>
                      <td className="whitespace-nowrap py-2.5 pr-4 font-mono text-[12.5px] text-ink-100">
                        {fmtDate(tr.date)}
                        {holdDays(tr) > 0 && (
                          <span className="ml-1.5 rounded-sm bg-[rgb(var(--overlay)/0.07)] px-1 py-0.5 text-[9.5px] font-medium text-ink-100">
                            {holdDays(tr)}{t('td.dur.d')}
                          </span>
                        )}
                      </td>
                      {showAccount && (
                        <td className="py-2.5 pr-4 whitespace-nowrap">
                          <QuickMenu<string>
                            trigger={
                              tr.accountId && accountById.has(tr.accountId) ? (
                                <span
                                  title={accountById.get(tr.accountId)!.name}
                                  className="inline-block max-w-[180px] truncate align-middle rounded-md bg-[rgb(var(--overlay)/0.04)] px-2 py-1 text-[11.5px] text-ink-50"
                                >
                                  {accountById.get(tr.accountId)!.name}
                                </span>
                              ) : (
                                <span className="inline-block rounded-md border border-dashed border-[rgb(var(--overlay)/0.08)] px-2 py-1 text-[11.5px] text-ink-100">
                                  {t('trades.pill.assignAcct')}
                                </span>
                              )
                            }
                            current={tr.accountId ?? '__none'}
                            width={200}
                            align="left"
                            options={[
                              ...tradableAccounts.map((a) => ({
                                value: a.id,
                                label: (
                                  <span className="flex flex-col leading-tight">
                                    <span className="text-[12px] text-ink-100">{a.name}</span>
                                    <span className="text-[10px] uppercase tracking-widest text-ink-100">
                                      {t(`acct.status.${a.status}`)}
                                    </span>
                                  </span>
                                ),
                              })),
                              {
                                value: '__none',
                                label: <span className="text-[12px] text-ink-100">{t('trades.pill.noAcct')}</span>,
                              },
                            ]}
                            onSelect={(v) =>
                              updateTrade(tr.id, { accountId: v === '__none' ? null : v })
                            } disabled={isReadonlyDemo()}
                          />
                        </td>
                      )}
                      <td className="py-2.5 pr-4">
                        <div className="flex items-center gap-2">
                          <TickerLogo symbol={tr.symbol} size={18} />
                          <span className="font-medium text-ink-50">{tr.symbol}</span>
                          {(tr.notes || (tr.screenshots?.length ?? 0) > 0) && (
                            <span className="ml-0.5 inline-flex items-center gap-1 text-ink-100">
                              {tr.notes && (
                                <span title={t('trades.ind.note')}>
                                  <StickyNote size={11.5} strokeWidth={1.75} />
                                </span>
                              )}
                              {(tr.screenshots?.length ?? 0) > 0 && (
                                <span title={t('trades.ind.shots')}>
                                  <Camera size={11.5} strokeWidth={1.75} />
                                </span>
                              )}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 pr-4">
                        <QuickMenu<TradeSide>
                          trigger={<SidePill side={tr.side} />}
                          current={tr.side}
                          width={140}
                          options={[
                            { value: 'long',  label: <SidePill side="long" />  },
                            { value: 'short', label: <SidePill side="short" /> },
                          ]}
                          onSelect={(v) => updateTrade(tr.id, { side: v })} disabled={isReadonlyDemo()}
                        />
                      </td>
                      <td className="py-2.5 pr-4">
                        <QuickMenu<TradeSession | '__none'>
                          trigger={
                            tr.session ? (
                              <SessionPill session={tr.session} />
                            ) : (
                              <span className="inline-block rounded-md border border-dashed border-[rgb(var(--overlay)/0.08)] px-2 py-1 text-[11.5px] text-ink-100">
                                {t('session.label')}
                              </span>
                            )
                          }
                          current={tr.session ?? '__none'}
                          width={170}
                          align="left"
                          options={[
                            ...(['asia', 'frankfurt', 'london', 'ny', 'off'] as TradeSession[]).map((s) => ({
                              value: s,
                              label: <SessionPill session={s} />,
                            })),
                            {
                              value: '__none' as const,
                              label: <span className="text-[12px] text-ink-100">{t('trades.session.clear')}</span>,
                            },
                          ]}
                          onSelect={(v) => updateTrade(tr.id, { session: v === '__none' ? null : v })} disabled={isReadonlyDemo()}
                        />
                      </td>
                      {prefs.result && (
                        <td className="py-2.5 pr-4 text-center">
                          <QuickMenu<'win' | 'lose' | 'be' | 'open' | 'skip'>
                            trigger={
                              <ResultPill status={tr.status} result={tr.effectiveResult} />
                            }
                            current={tr.status === 'open' ? 'open' : tr.status === 'skipped' ? 'skip' : tr.effectiveResult}
                            width={160}
                            options={[
                              { value: 'win',  label: <ResultPill status="closed"  result="win"  /> },
                              { value: 'be',   label: <ResultPill status="closed"  result="be"   /> },
                              { value: 'lose', label: <ResultPill status="closed"  result="lose" /> },
                              { value: 'open', label: <ResultPill status="open"    result={null} /> },
                              { value: 'skip', label: <ResultPill status="skipped" result={null} /> },
                            ]}
                            onSelect={(v) => {
                              if (v === 'open') {
                                void updateTrade(tr.id, { status: 'open', result: null })
                              } else if (v === 'skip') {
                                void updateTrade(tr.id, { status: 'skipped', result: null, exit: null })
                              } else {
                                void updateTrade(tr.id, { status: 'closed', result: v })
                              }
                            }} disabled={isReadonlyDemo()}
                          />
                        </td>
                      )}
                      {prefs.riskPct && (
                        <td className="py-2.5 pr-4 text-left font-mono text-[13px] text-ink-100">
                          {tr.riskPct != null ? `${tr.riskPct.toFixed(2)}%` : <Dash />}
                        </td>
                      )}
                      {prefs.entry && prefs.exit ? (
                        <td className="whitespace-nowrap py-2.5 pr-4 text-left font-mono text-[13px] text-ink-100">
                          {tr.entry != null ? tr.entry.toLocaleString('en-US') : '—'}
                          <span className="mx-1 text-ink-100">→</span>
                          {tr.exit != null ? tr.exit.toLocaleString('en-US') : '—'}
                        </td>
                      ) : (
                        <>
                          {prefs.entry && (
                            <td className="py-2.5 pr-4 text-left font-mono text-[13px] text-ink-100">
                              {tr.entry != null ? tr.entry.toLocaleString('en-US') : <Dash />}
                            </td>
                          )}
                          {prefs.exit && (
                            <td className="py-2.5 pr-4 text-left font-mono text-[13px] text-ink-100">
                              {tr.exit != null ? tr.exit.toLocaleString('en-US') : <Dash />}
                            </td>
                          )}
                        </>
                      )}
                      {prefs.rr && (
                        <td className="whitespace-nowrap py-2.5 pr-4 text-left">
                          {(() => {
                            const isC = tr.status === 'closed'
                            const r = isC ? realizedR(tr) : (tr.rr ?? null)
                            if (r == null) return <Dash />
                            return (
                              <span className="inline-flex items-center gap-2">
                                {isC && tr.effectiveResult != null && <RBar r={r} />}
                                <span
                                  className={[
                                    'font-mono text-[13.5px] font-medium',
                                    isC ? (r > 0 ? 'text-up' : r < 0 ? 'text-down' : 'text-ink-100') : 'text-ink-100',
                                  ].join(' ')}
                                >
                                  {r >= 0 ? '+' : '−'}{Math.abs(r).toFixed(2)}R
                                </span>
                              </span>
                            )
                          })()}
                        </td>
                      )}
                      {showPnl && (() => {
                        const effective = pnlOf(tr, capitalForTrade(tr))
                        const hasValue = isClosed && effective != null
                        if (!hasValue) {
                          return <td className="py-2.5 pr-4 text-left"><Dash /></td>
                        }
                        const pct = showPct ? pctOf(tr) : null
                        const tone = effective >= 0 ? 'text-up' : 'text-down'
                        return (
                          <td className={['py-2.5 pr-3 whitespace-nowrap text-left font-mono text-[14px] font-medium', tone].join(' ')}>
                            {effective >= 0 ? '+' : ''}{formatMoney(effective, profile.currency)}
                            {pct != null && (
                              <>
                                <span className="mx-1 text-ink-100">/</span>
                                {pct >= 0 ? '+' : ''}{pct.toFixed(2)}%
                              </>
                            )}
                          </td>
                        )
                      })()}
                      <td className="w-16 py-2.5 px-2">
                        <div className="flex items-center justify-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => navigate(`/app/trades/${tr.id}`)}
                            aria-label={t('trades.action.open')}
                            title={t('trades.action.open')}
                            className="flex h-6 w-6 items-center justify-center rounded-md text-ink-100 opacity-0 transition-colors hover:bg-[rgb(var(--overlay)/0.05)] hover:text-ink-50 focus:opacity-100 group-hover:opacity-100"
                          >
                            <Maximize2 size={13} strokeWidth={1.75} />
                          </button>
                        <QuickMenu<'edit' | 'delete'> disabled={isReadonlyDemo()}
                          trigger={
                            <span className="flex h-6 w-6 items-center justify-center rounded-md text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.05)] hover:text-ink-50">
                              <MoreHorizontal size={13} strokeWidth={1.75} />
                            </span>
                          }
                          current={null}
                          align="right"
                          width={160}
                          options={[
                            {
                              value: 'edit',
                              label: (
                                <span className="flex items-center gap-2 text-ink-100">
                                  <Pencil size={12} strokeWidth={1.75} />
                                  {t('trades.action.edit')}
                                </span>
                              ),
                            },
                            {
                              value: 'delete',
                              label: (
                                <span className="flex items-center gap-2 text-down">
                                  <Trash2 size={12} strokeWidth={1.75} />
                                  {t('trades.action.delete')}
                                </span>
                              ),
                            },
                          ]}
                          onSelect={(v) => {
                            if (v === 'edit') setEditing(tr)
                            else setConfirmDeleteTrade(tr)
                          }}
                        />
                        </div>
                      </td>
                    </tr>
                  )
                  }
                  const rows: ReactNode[] = []
                  const pushUnit = (u: TradeUnit) => {
                    if (u.type === 'single') {
                      rows.push(renderTableRow(u.t))
                      return
                    }
                    const agg = groupAgg(u.members)
                    const lead = u.members[0]
                    const open = expandedGroups.has(u.linkId)
                    rows.push(
                      <Fragment key={u.linkId}>
                        <tr
                          className="group cursor-pointer border-b border-[rgb(var(--overlay)/0.06)] transition-colors hover:bg-[rgb(var(--overlay)/0.035)]"
                          onClick={() => toggleGroup(u.linkId)}
                        >
                          <td colSpan={20} className="py-2.5 pl-3 pr-3">
                            <div className="flex items-center gap-2.5 text-[14.5px]">
                              <ChevronRight size={14} className={['shrink-0 text-ink-100 transition-transform', open ? 'rotate-90' : ''].join(' ')} />
                              <TickerLogo symbol={lead.symbol} size={18} />
                              <span className="font-medium text-ink-50">{lead.symbol}</span>
                              <SidePill side={lead.side} />
                              <span className="inline-flex items-center gap-1 rounded-md bg-accent-soft px-1.5 py-0.5 text-[10px] font-medium text-accent">
                                <Link2 size={10} /> {t('trades.link.onN', { n: agg.count })}
                              </span>
                              {prefs.result && <ResultPill status={lead.status} result={lead.effectiveResult} />}
                              <span className="ml-auto flex items-center gap-3 font-mono">
                                {agg.pct != null && (
                                  <span className={['text-[12px]', agg.pct >= 0 ? 'text-up/80' : 'text-down/80'].join(' ')}>
                                    {agg.pct >= 0 ? '+' : ''}{agg.pct.toFixed(2)}%
                                  </span>
                                )}
                                {agg.pnl != null ? (
                                  <span className={['text-[14px] font-semibold', agg.pnl >= 0 ? 'text-up' : 'text-down'].join(' ')}>
                                    {agg.pnl >= 0 ? '+' : ''}{formatMoney(agg.pnl, profile.currency)}
                                  </span>
                                ) : (
                                  <span className="text-ink-600">—</span>
                                )}
                              </span>
                            </div>
                          </td>
                        </tr>
                        {open && u.members.map((m) => renderTableRow(m, true))}
                      </Fragment>,
                    )
                  }
                  for (const u of group.visibleUnits) {
                    pushUnit(u)
                  }
                  return rows
                  })()}
                  </Fragment>
                ))}
              </tbody>
            </table>
            </div>
            )}

            {viewMode === 'card' && (
            <div>
              {visibleMonthGroups.map((group, gIdx) => (
                <Fragment key={group.key}>
                  {group.label && (
                    <div className={gIdx === 0 ? 'mt-1' : 'mt-9'}>
                      <MonthGroupHeader
                        label={group.label}
                        pctSum={group.pctSum}
                        hasPct={group.hasPct}
                        wins={group.wins}
                        losses={group.losses}
                        tradeCount={group.trades.length}
                      />
                    </div>
                  )}
                  <div className="mt-3 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                    {(() => {
                      const renderCard = (tr: ComputedTrade) => {
                      const isClosed = tr.status === 'closed'
                      const effective = pnlOf(tr, capitalForTrade(tr))
                      const r = tr.status === 'closed' ? realizedR(tr) : tr.rr ?? null
                      const acct = tr.accountId ? accountById.get(tr.accountId) : null
                      return (
                        <button
                          key={tr.id}
                          type="button"
                          onClick={() => navigate(`/app/trades/${tr.id}`)}
                          className="group flex w-full flex-col rounded-2xl border border-[rgb(var(--overlay)/0.08)] bg-[rgb(var(--overlay)/0.02)] p-4 text-left transition-colors hover:border-[rgb(var(--overlay)/0.14)] hover:bg-[rgb(var(--overlay)/0.035)]"
                        >
                          <div className="flex items-center gap-2.5">
                            <span className="font-mono text-[11px] text-ink-100">#{tradeNumbers.get(tr.id) ?? '?'}</span>
                            <TickerLogo symbol={tr.symbol} size={22} />
                            <span className="text-[15px] font-semibold text-ink-50">{tr.symbol}</span>
                            <SidePill side={tr.side} />
                            {tr.favourite && <Star size={14} className="ml-auto shrink-0 fill-current text-accent" />}
                          </div>

                          <div className="mt-3 flex items-center justify-between gap-2 border-y border-[rgb(var(--overlay)/0.06)] py-2.5">
                            {prefs.result ? <ResultPill status={tr.status} result={tr.effectiveResult} /> : <span />}
                            <div className="text-right">
                              {showPnl && isClosed && effective != null ? (
                                <>
                                  <div className={['font-mono text-[17px] font-semibold leading-none', effective >= 0 ? 'text-up' : 'text-down'].join(' ')}>
                                    {effective >= 0 ? '+' : ''}{formatMoney(effective, profile.currency)}
                                  </div>
                                  {(() => {
                                    const pct = pctOf(tr)
                                    return pct != null ? (
                                      <div className={['mt-1 font-mono text-[11.5px]', effective >= 0 ? 'text-up/80' : 'text-down/80'].join(' ')}>
                                        {pct >= 0 ? '+' : ''}{pct.toFixed(2)}%
                                      </div>
                                    ) : null
                                  })()}
                                </>
                              ) : r != null ? (
                                <div className="font-mono text-[15px] font-medium text-ink-100">
                                  {r >= 0 ? '+' : '−'}{Math.abs(r).toFixed(2)}R
                                </div>
                              ) : (
                                <span className="text-ink-600">—</span>
                              )}
                            </div>
                          </div>

                          <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5">
                            <CardField label={t('trades.col.date')} value={fmtDate(tr.date)} />
                            <CardField label={t('trades.col.session')} value={tr.session ? SESSION_LABELS[tr.session] : null} />
                            <CardField label={t('trades.col.entry')} value={tr.entry != null ? tr.entry.toLocaleString('en-US') : null} mono />
                            <CardField label={t('trades.col.exit')} value={tr.exit != null ? tr.exit.toLocaleString('en-US') : null} mono />
                            <CardField label={t('modal.field.stop')} value={tr.stop != null ? tr.stop.toLocaleString('en-US') : null} mono />
                            <CardField label={t('modal.field.tp')} value={tr.takeProfit != null ? tr.takeProfit.toLocaleString('en-US') : null} mono />
                            <CardField label={t('trades.col.rr')} value={r != null ? `${r >= 0 ? '+' : '−'}${Math.abs(r).toFixed(2)}R` : null} mono />
                            <CardField label={t('trades.col.risk')} value={tr.riskPct != null ? `${tr.riskPct.toFixed(2)}%` : null} mono />
                            {tr.size != null && <CardField label={t('modal.field.size')} value={String(tr.size)} mono />}
                            {showAccount && <CardField label={t('trades.col.account')} value={acct?.name ?? null} />}
                          </div>

                          {prefs.setup && tr.setup && (
                            <div className="mt-3 flex items-center gap-2">
                              <span className="text-[9.5px] uppercase tracking-[0.14em] text-ink-100">{t('trades.col.setup')}</span>
                              <span className="rounded-md bg-[rgb(var(--overlay)/0.05)] px-2 py-0.5 text-[11.5px] text-ink-100">{tr.setup}</span>
                            </div>
                          )}

                          {tr.notes && (
                            <p className="mt-2.5 line-clamp-2 text-[11.5px] leading-relaxed text-ink-100">{tr.notes}</p>
                          )}
                        </button>
                      )
                      }
                      return group.visibleUnits.map((u) => {
                        if (u.type === 'single') return renderCard(u.t)
                        const agg = groupAgg(u.members)
                        const lead = u.members[0]
                        return (
                          <button
                            key={u.linkId}
                            type="button"
                            onClick={() => navigate(`/app/trades/${lead.id}`)}
                            className="group flex w-full flex-col rounded-2xl border border-accent-dim/40 bg-accent-soft/40 p-4 text-left transition-colors hover:border-accent-dim/60 hover:bg-accent-soft/60"
                          >
                            <div className="flex items-center gap-2.5">
                              <TickerLogo symbol={lead.symbol} size={22} />
                              <span className="text-[15px] font-semibold text-ink-50">{lead.symbol}</span>
                              <SidePill side={lead.side} />
                              <span className="ml-auto inline-flex items-center gap-1 rounded-md bg-accent-soft px-1.5 py-0.5 text-[10px] font-medium text-accent">
                                <Link2 size={10} /> {t('trades.link.onN', { n: agg.count })}
                              </span>
                            </div>
                            <div className="mt-3 flex items-center justify-between gap-2 border-y border-[rgb(var(--overlay)/0.06)] py-2.5">
                              {prefs.result ? <ResultPill status={lead.status} result={lead.effectiveResult} /> : <span />}
                              <div className="text-right">
                                {agg.pnl != null ? (
                                  <>
                                    <div className={['font-mono text-[17px] font-semibold leading-none', agg.pnl >= 0 ? 'text-up' : 'text-down'].join(' ')}>
                                      {agg.pnl >= 0 ? '+' : ''}{formatMoney(agg.pnl, profile.currency)}
                                    </div>
                                    {agg.pct != null && (
                                      <div className={['mt-1 font-mono text-[11.5px]', agg.pnl >= 0 ? 'text-up/80' : 'text-down/80'].join(' ')}>
                                        {agg.pct >= 0 ? '+' : ''}{agg.pct.toFixed(2)}%
                                      </div>
                                    )}
                                  </>
                                ) : (
                                  <span className="text-ink-600">—</span>
                                )}
                              </div>
                            </div>
                            <div className="mt-3 space-y-1.5">
                              <span className="text-[9.5px] uppercase tracking-[0.14em] text-ink-100">{t('trades.col.account')}</span>
                              {u.members.map((m) => {
                                const mp = pnlOf(m, capitalForTrade(m))
                                const macct = m.accountId ? accountById.get(m.accountId) : null
                                return (
                                  <div key={m.id} className="flex items-center justify-between gap-2 text-[11.5px]">
                                    <span className="truncate text-ink-100">{macct?.name ?? t('trades.pill.noAcct')}</span>
                                    <span className="shrink-0 font-mono text-ink-100">
                                      {formatMoney(capitalForTrade(m), profile.currency, { compact: true })}
                                      <span className="mx-1 text-ink-600">·</span>
                                      {mp != null ? (
                                        <span className={mp >= 0 ? 'text-up' : 'text-down'}>{mp >= 0 ? '+' : ''}{formatMoney(mp, profile.currency)}</span>
                                      ) : '—'}
                                    </span>
                                  </div>
                                )
                              })}
                            </div>
                          </button>
                        )
                      })
                    })()}
                  </div>
                </Fragment>
              ))}
            </div>
            )}

            {viewMode === 'inline' && (
            <div>
              {visibleMonthGroups.map((group, gIdx) => (
                <Fragment key={group.key}>
                  {group.label && (
                    <div className={gIdx === 0 ? 'mt-1' : 'mt-9'}>
                      <MonthGroupHeader
                        label={group.label}
                        pctSum={group.pctSum}
                        hasPct={group.hasPct}
                        wins={group.wins}
                        losses={group.losses}
                        tradeCount={group.trades.length}
                      />
                    </div>
                  )}
                  <div className="mt-2.5 divide-y divide-[rgb(var(--overlay)/0.05)] overflow-hidden rounded-xl border border-[rgb(var(--overlay)/0.07)] bg-[rgb(var(--overlay)/0.02)]">
                    {(() => {
                      const renderInlineRow = (tr: ComputedTrade) => {
                        const isClosed = tr.status === 'closed'
                        const effective = pnlOf(tr, capitalForTrade(tr))
                        const r = tr.status === 'closed' ? realizedR(tr) : tr.rr ?? null
                        return (
                        <button
                          key={tr.id}
                          type="button"
                          onClick={() => navigate(`/app/trades/${tr.id}`)}
                          className="group flex w-full items-center gap-3 px-3.5 py-2.5 text-left text-[12.5px] transition-colors hover:bg-[rgb(var(--overlay)/0.04)]"
                        >
                          <span className="w-7 shrink-0 font-mono text-[11px] text-ink-100">#{tradeNumbers.get(tr.id) ?? '?'}</span>
                          <TickerLogo symbol={tr.symbol} size={18} />
                          <span className="w-16 shrink-0 truncate font-medium text-ink-50">{tr.symbol}</span>
                          <SidePill side={tr.side} />
                          <span className="hidden w-[68px] shrink-0 whitespace-nowrap font-mono text-[11.5px] text-ink-100 sm:inline">
                            {fmtDate(tr.date)}
                          </span>
                          {tr.session && (
                            <span className="hidden lg:inline-flex">
                              <SessionPill session={tr.session} />
                            </span>
                          )}
                          {prefs.result && <ResultPill status={tr.status} result={tr.effectiveResult} />}
                          {prefs.setup && tr.setup && (
                            <span className="hidden max-w-[120px] truncate text-[11.5px] text-ink-100 xl:inline">{tr.setup}</span>
                          )}

                          <span className="ml-auto flex shrink-0 items-center gap-3 font-mono sm:gap-4">
                            {tr.entry != null && tr.exit != null && (
                              <span className="hidden whitespace-nowrap text-[11.5px] text-ink-100 lg:inline">
                                {tr.entry.toLocaleString('en-US')}
                                <span className="mx-1 text-ink-600">→</span>
                                {tr.exit.toLocaleString('en-US')}
                              </span>
                            )}
                            {tr.riskPct != null && (
                              <span className="hidden w-12 text-right text-[11.5px] text-ink-100 md:inline">{tr.riskPct.toFixed(2)}%</span>
                            )}
                            {r != null && (
                              <span className="w-14 text-right text-[12px] text-ink-100">
                                {r >= 0 ? '+' : '−'}{Math.abs(r).toFixed(2)}R
                              </span>
                            )}
                            {showPnl && isClosed && effective != null ? (
                              <span className={['w-[92px] text-right text-[13px] font-medium', effective >= 0 ? 'text-up' : 'text-down'].join(' ')}>
                                {effective >= 0 ? '+' : ''}{formatMoney(effective, profile.currency)}
                              </span>
                            ) : (
                              <span className="w-[92px] text-right text-ink-600">—</span>
                            )}
                          </span>
                          {tr.favourite ? (
                            <Star size={13} className="shrink-0 fill-current text-accent" />
                          ) : (
                            <span className="w-[13px] shrink-0" />
                          )}
                        </button>
                        )
                      }
                      return group.visibleUnits.map((u) => {
                        if (u.type === 'single') return renderInlineRow(u.t)
                        const agg = groupAgg(u.members)
                        const lead = u.members[0]
                        const open = expandedGroups.has(u.linkId)
                        return (
                          <Fragment key={u.linkId}>
                            <button
                              type="button"
                              onClick={() => toggleGroup(u.linkId)}
                              className="group flex w-full items-center gap-3 px-3.5 py-2.5 text-left text-[12.5px] transition-colors hover:bg-[rgb(var(--overlay)/0.04)]"
                            >
                              <ChevronRight size={13} className={['shrink-0 text-ink-100 transition-transform', open ? 'rotate-90' : ''].join(' ')} />
                              <TickerLogo symbol={lead.symbol} size={18} />
                              <span className="w-16 shrink-0 truncate font-medium text-ink-50">{lead.symbol}</span>
                              <SidePill side={lead.side} />
                              <span className="inline-flex items-center gap-1 rounded-md bg-accent-soft px-1.5 py-0.5 text-[10px] font-medium text-accent">
                                <Link2 size={10} /> {t('trades.link.onN', { n: agg.count })}
                              </span>
                              {prefs.result && <ResultPill status={lead.status} result={lead.effectiveResult} />}
                              <span className="ml-auto flex shrink-0 items-center gap-3 font-mono sm:gap-4">
                                {agg.pct != null && (
                                  <span className={['hidden w-12 text-right text-[11.5px] sm:inline', agg.pct >= 0 ? 'text-up/80' : 'text-down/80'].join(' ')}>
                                    {agg.pct >= 0 ? '+' : ''}{agg.pct.toFixed(2)}%
                                  </span>
                                )}
                                {agg.pnl != null ? (
                                  <span className={['w-[92px] text-right text-[13px] font-semibold', agg.pnl >= 0 ? 'text-up' : 'text-down'].join(' ')}>
                                    {agg.pnl >= 0 ? '+' : ''}{formatMoney(agg.pnl, profile.currency)}
                                  </span>
                                ) : (
                                  <span className="w-[92px] text-right text-ink-600">—</span>
                                )}
                              </span>
                              <span className="w-[13px] shrink-0" />
                            </button>
                            {open && (
                              <div className="divide-y divide-[rgb(var(--overlay)/0.05)] bg-[rgb(var(--overlay)/0.015)] [box-shadow:inset_2px_0_0_0_var(--color-accent)]">
                                {u.members.map(renderInlineRow)}
                              </div>
                            )}
                          </Fragment>
                        )
                      })
                    })()}
                  </div>
                </Fragment>
              ))}
            </div>
            )}
            {visibleTradeUnitCount < totalTradeUnits && (
              <div className="mt-6 flex justify-center">
                <button
                  type="button"
                  onClick={loadMoreTrades}
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[rgb(var(--overlay)/0.12)] bg-[rgb(var(--overlay)/0.03)] px-5 text-[12.5px] font-medium text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.06)] hover:text-ink-50"
                >
                  {lang === 'ru' ? 'Показать ещё' : lang === 'uk' ? 'Показати ще' : 'Show more'}
                </button>
              </div>
            )}
            <div className="mt-6 border-t-2 border-[rgb(var(--overlay)/0.08)]">
              <FooterStats stats={stats} currency={profile.currency} />
            </div>
          </>
        )}
      </div>
      </motion.div>

      <BulkActionBar
        count={selectedIds.size}
        accounts={tradableAccounts}
        onAssignAccount={(accountId) => {
          for (const id of selectedIds) void updateTrade(id, { accountId })
          clearSelection()
        }}
        onLink={handleLinkSelected}
        onUnlink={handleUnlinkSelected}
        canLink={canLink}
        canUnlink={canUnlink}
        onDelete={() => setConfirmBulkDelete(true)}
        onClear={clearSelection}
      />

      <AddTradeModal open={modalOpen} onClose={closeModal} editTrade={editing} />
      <ConfirmDialog
        open={needAccountOpen}
        title={t('trades.needAccount.title')}
        confirmLabel={t('trades.needAccount.cta')}
        cancelLabel={t('common.cancel')}
        onConfirm={() => {
          setNeedAccountOpen(false)
          setCreateAccountOpen(true)
        }}
        onCancel={() => setNeedAccountOpen(false)}
      />
      <AccountEditModal
        open={createAccountOpen}
        account={null}
        currency={profile.currency}
        onClose={() => setCreateAccountOpen(false)}
        onCreated={(acc) => {
          setActiveAccountId(acc.id)
          setCreateAccountOpen(false)
          setAddOpen(true)
        }}
      />
      <ConfirmDialog
        open={confirmBulkDelete}
        tone="danger"
        title={t('confirm.delete.bulk.title', { n: selectedIds.size })}
        message={t('confirm.delete.bulk.body')}
        confirmLabel={t('confirm.delete.bulk.btn')}
        onConfirm={() => {
          for (const id of selectedIds) void deleteTrade(id)
          clearSelection()
          setConfirmBulkDelete(false)
        }}
        onCancel={() => setConfirmBulkDelete(false)}
      />
      <ConfirmDialog
        open={confirmDeleteTrade !== null}
        tone="danger"
        title={t('confirm.delete.trade.title')}
        message={
          confirmDeleteTrade
            ? t('confirm.delete.trade.body', {
                symbol: confirmDeleteTrade.symbol,
                date: fmtDate(confirmDeleteTrade.date),
              })
            : undefined
        }
        confirmLabel={t('common.delete')}
        onConfirm={() => {
          if (confirmDeleteTrade) void deleteTrade(confirmDeleteTrade.id)
          setConfirmDeleteTrade(null)
        }}
        onCancel={() => setConfirmDeleteTrade(null)}
      />
    </div>
  )
}

function CardField({ label, value, mono }: { label: string; value: string | null; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <div className="text-[9.5px] uppercase tracking-[0.14em] text-ink-100">{label}</div>
      <div className={['mt-0.5 truncate text-[12.5px] text-ink-100', mono ? 'font-mono' : ''].join(' ')}>
        {value == null || value === '' ? <span className="text-ink-600">—</span> : value}
      </div>
    </div>
  )
}

function ViewSwitcher({
  value,
  onChange,
  className = '',
}: {
  value: ViewMode
  onChange: (m: ViewMode) => void
  className?: string
}) {
  const { t } = useT()
  const items = [
    { id: 'table' as const, Icon: Table2, label: t('trades.view.table') },
    { id: 'card' as const, Icon: LayoutGrid, label: t('trades.view.card') },
    { id: 'inline' as const, Icon: Rows3, label: t('trades.view.inline') },
  ]
  return (
    <div className={['xp-segmented inline-flex rounded-full border border-control-border p-0.5', className].join(' ')}>
      {items.map(({ id, Icon, label }) => (
        <button
          key={id}
          type="button"
          onClick={() => onChange(id)}
          aria-label={label}
          title={label}
          aria-pressed={value === id}
          className={[
            'flex h-7 w-8 items-center justify-center rounded-full transition-colors',
            value === id ? 'bg-secondary text-secondary-foreground' : 'text-ink-100 hover:bg-accent-soft hover:text-accent',
          ].join(' ')}
        >
          <Icon size={15} strokeWidth={1.75} />
        </button>
      ))}
    </div>
  )
}

function SortableTh({
  field,
  label,
  align,
  sortBy,
  sortDir,
  onSort,
}: {
  field: SortField
  label: string
  align?: 'left' | 'right' | 'center'
  sortBy: SortField
  sortDir: SortDir
  onSort: (f: SortField) => void
}) {
  const active = sortBy === field
  const justify =
    align === 'right'
      ? 'justify-end'
      : align === 'center'
        ? 'justify-center'
        : 'justify-start'
  return (
    <th className="py-2 pr-4 font-normal">
      <button
        type="button"
        onClick={() => onSort(field)}
        className={[
          'group inline-flex w-full items-center gap-1 text-[10px] uppercase tracking-[0.16em] transition-colors',
          justify,
          active ? 'text-ink-50' : 'text-ink-100 hover:text-ink-100',
        ].join(' ')}
      >
        {label}
        {active ? (
          sortDir === 'asc'
            ? <ArrowUp size={10} strokeWidth={2} />
            : <ArrowDown size={10} strokeWidth={2} />
        ) : (
          <ArrowDown size={10} strokeWidth={2} className="opacity-0 transition-opacity group-hover:opacity-30" />
        )}
      </button>
    </th>
  )
}

function FooterStats({
  stats,
  currency,
}: {
  stats: {
    total: number
    wins: number
    losses: number
    breakevens: number
    skipped: number
    winRate: number | null
    avgRr: number | null
    pnlSum: number
    hasPnl: boolean
    pctSum: number
    hasPct: boolean
  }
  currency: Currency
}) {
  const { t } = useT()
  const closed = stats.wins + stats.losses
  const winShare = closed > 0 ? (stats.wins / closed) * 100 : null
  return (
    <div className="flex flex-wrap items-center gap-x-7 gap-y-3 py-4 text-[11.5px]">
      <FooterStat label={t('trades.footer.total')} value={stats.total.toString()} />
      {stats.wins + stats.losses + stats.breakevens > 0 && (
        <>
          <FooterStat
            label="W / L"
            value={
              <>
                <span className="text-up">{stats.wins}</span>
                <span className="text-ink-100"> / </span>
                <span className="text-down">{stats.losses}</span>
              </>
            }
          />
          {stats.breakevens > 0 && (
            <FooterStat label="B/E" value={stats.breakevens.toString()} tone="be" />
          )}
          {stats.skipped > 0 && (
            <FooterStat label={t('trades.filter.skipped')} value={stats.skipped.toString()} />
          )}
          {winShare != null && (
            <span className="inline-flex items-center gap-2.5">
              <span
                className="inline-flex h-1.5 w-24 overflow-hidden rounded-full bg-[rgb(var(--overlay)/0.06)]"
                aria-hidden
              >
                <span className="h-full bg-up/80" style={{ width: `${winShare}%` }} />
                <span className="h-full bg-down/80" style={{ width: `${100 - winShare}%` }} />
              </span>
              {stats.winRate != null && (
                <span className="font-mono text-[12.5px] text-ink-100">
                  {stats.winRate.toFixed(0)}%
                </span>
              )}
            </span>
          )}
        </>
      )}
      {stats.avgRr != null && (
        <FooterStat label={t('trades.footer.avgRr')} value={stats.avgRr.toFixed(2)} />
      )}
      <span className="ml-auto inline-flex flex-wrap items-baseline justify-end gap-x-6 gap-y-2">
        {stats.hasPnl && (
          <span className="inline-flex items-baseline gap-2">
            <span className="text-[10px] uppercase tracking-[0.14em] text-ink-100">
              {t('trades.footer.pnl')}
            </span>
            <span
              className={[
                'font-mono text-[14px] font-medium tabular-nums',
                stats.pnlSum >= 0 ? 'text-up' : 'text-down',
              ].join(' ')}
            >
              {stats.pnlSum >= 0 ? '+' : ''}
              {formatMoney(stats.pnlSum, currency)}
            </span>
          </span>
        )}
        {stats.hasPct && (
          <span className="inline-flex items-baseline gap-2">
            <span className="text-[10px] uppercase tracking-[0.14em] text-ink-100">
              {t('trades.footer.pct')}
            </span>
            <span
              className={[
                'font-mono text-[14px] font-medium tabular-nums',
                stats.pctSum >= 0 ? 'text-up' : 'text-down',
              ].join(' ')}
            >
              {stats.pctSum >= 0 ? '+' : ''}
              {stats.pctSum.toFixed(2)}%
            </span>
          </span>
        )}
      </span>
    </div>
  )
}

function FooterStat({
  label,
  value,
  tone,
  big,
}: {
  label: string
  value: React.ReactNode
  tone?: 'up' | 'down' | 'be'
  big?: boolean
}) {
  const color = tone === 'up' ? 'text-up' : tone === 'down' ? 'text-down' : tone === 'be' ? 'text-be' : 'text-ink-50'
  return (
    <span className="inline-flex items-baseline gap-2">
      <span className={['text-[10px] uppercase tracking-[0.14em]', tone === 'be' ? 'text-be' : 'text-ink-100'].join(' ')}>{label}</span>
      <span className={[
        'font-mono',
        big ? 'text-[14px]' : 'text-[12.5px]',
        color,
      ].join(' ')}>
        {value}
      </span>
    </span>
  )
}

function TradesSkeleton() {
  return (
    <div className="space-y-2.5" aria-hidden>
      <div className="mb-4 h-4 w-28 animate-pulse rounded bg-white/[0.06]" />
      {Array.from({ length: 7 }).map((_, i) => (
        <div
          key={i}
          className="flex items-center gap-4 rounded-lg border border-white/[0.04] bg-white/[0.015] px-4 py-3.5"
        >
          <div className="h-3.5 w-16 animate-pulse rounded bg-white/[0.06]" />
          <div className="h-3.5 w-24 animate-pulse rounded bg-white/[0.06]" />
          <div className="h-3.5 w-14 animate-pulse rounded bg-white/[0.05]" />
          <div className="ml-auto h-3.5 w-16 animate-pulse rounded bg-white/[0.05]" />
        </div>
      ))}
    </div>
  )
}

function EmptyState() {
  const { t } = useT()
  return <EmptyInscription title={t('empty.trades.title')} desc={t('empty.trades.desc')} />
}

function FilteredEmpty({ onReset }: { onReset: () => void }) {
  const { t } = useT()
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <p className="text-[13.5px] text-ink-100">{t('empty.filtered.title')}</p>
      <button
        onClick={onReset}
        className="mt-3 text-[12px] text-accent hover:text-ink-50 transition-colors"
      >
        {t('empty.filtered.btn')}
      </button>
    </div>
  )
}
