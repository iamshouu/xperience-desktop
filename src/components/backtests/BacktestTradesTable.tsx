import { useMemo, useState } from 'react'
import { ArrowDown, ArrowDownRight, ArrowUp, ArrowUpRight, Image as ImageIcon, Maximize2, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import TickerLogo from '../TickerLogo'
import QuickMenu from '../QuickMenu'
import { effectiveR, moneyFor, type ComputedBacktestTrade } from '../../lib/backtests'
import { type TradeSession } from '../../lib/trades'
import { SessionSwatch } from '../SessionMarker'
import { formatMoney, type Currency } from '../../lib/profile'
import { toneOf } from './terminal'
import { useT } from '../../hooks/useT'
import { localeOf, type Lang } from '../../lib/i18n'

type Unit = 'R' | 'money'

type SortField = 'num' | 'date' | 'symbol' | 'side' | 'session' | 'setup' | 'result' | 'risk' | 'entry' | 'exit' | 'rr' | 'value'
type SortDir = 'asc' | 'desc'

interface Props {
  trades: ComputedBacktestTrade[]
  unit: Unit
  capital: number
  defaultRiskPct: number
  currency: Currency
  onView: (t: ComputedBacktestTrade) => void
  onEdit: (t: ComputedBacktestTrade) => void
  onDelete: (id: string) => void
}

const SESSION_ORDER: Record<TradeSession, number> = { asia: 0, frankfurt: 1, london: 2, ny: 3, off: 4 }

function fmtDate(iso: string, lang: Lang) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return new Intl.DateTimeFormat(localeOf(lang), { day: 'numeric', month: 'short' }).format(d)
}

export default function BacktestTradesTable({ trades, unit, capital, defaultRiskPct, currency, onView, onEdit, onDelete }: Props) {
  const { t, lang } = useT()
  const resultMeta: Record<string, { label: string; cls: string }> = {
    win: { label: t('bt.report.table.win'), cls: 'bg-up/15 text-up' },
    lose: { label: t('bt.report.table.lose'), cls: 'bg-down/15 text-down' },
    be: { label: t('bt.report.table.be'), cls: 'bg-[rgb(var(--overlay)/0.06)] text-ink-100' },
  }
  const [sortBy, setSortBy] = useState<SortField>('date')
  const [sortDir, setSortDir] = useState<SortDir>('desc')

  const valueOf = (t: ComputedBacktestTrade) => (unit === 'R' ? effectiveR(t) : moneyFor(t, capital, defaultRiskPct))
  const fmtVal = (n: number) => (unit === 'R' ? `${n > 0 ? '+' : ''}${n.toFixed(2)}R` : `${n > 0 ? '+' : n < 0 ? '−' : ''}${formatMoney(Math.abs(n), currency)}`)

  const numbers = useMemo(() => {
    const byCreated = [...trades].sort((a, b) => a.createdAt - b.createdAt)
    const map = new Map<string, number>()
    byCreated.forEach((t, i) => map.set(t.id, i + 1))
    return map
  }, [trades])

  const sorted = useMemo(() => {
    const get = (t: ComputedBacktestTrade): number | string | null => {
      switch (sortBy) {
        case 'num': return numbers.get(t.id) ?? 0
        case 'date': return new Date(t.date).getTime() || 0
        case 'symbol': return t.symbol
        case 'side': return t.side
        case 'session': return t.session ? SESSION_ORDER[t.session] : null
        case 'setup': return t.setup || ''
        case 'result': return t.effectiveResult ?? ''
        case 'risk': return t.riskPct
        case 'entry': return t.entry
        case 'exit': return t.exit
        case 'rr': return t.rr
        case 'value': return t.status === 'closed' ? valueOf(t) : null
        default: return null
      }
    }
    return [...trades].sort((a, b) => {
      const av = get(a), bv = get(b)
      if (av == null && bv == null) return 0
      if (av == null) return 1
      if (bv == null) return -1
      if (av < bv) return sortDir === 'asc' ? -1 : 1
      if (av > bv) return sortDir === 'asc' ? 1 : -1
      return 0
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trades, sortBy, sortDir, unit, capital, defaultRiskPct, numbers])

  const toggleSort = (f: SortField) =>
    sortBy === f ? setSortDir((d) => (d === 'asc' ? 'desc' : 'asc')) : (setSortBy(f), setSortDir('desc'))

  const agg = useMemo(() => {
    const closed = trades.filter((t) => t.status === 'closed')
    const wins = closed.filter((t) => t.effectiveResult === 'win').length
    const losses = closed.filter((t) => t.effectiveResult === 'lose').length
    const decided = wins + losses
    const rrVals = trades.filter((t) => t.rr != null).map((t) => t.rr as number)
    const net = closed.reduce((s, t) => s + valueOf(t), 0)
    return {
      total: trades.length,
      wins,
      losses,
      winRate: decided > 0 ? (wins / decided) * 100 : null,
      avgRr: rrVals.length ? rrVals.reduce((a, b) => a + b, 0) / rrVals.length : null,
      net,
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trades, unit, capital, defaultRiskPct])

  return (
    <div className="overflow-hidden rounded-xl border border-ink-600 bg-ink-800 [[data-theme=light]_&]:bg-ink-700">
      <div className="flex flex-col gap-4 border-b border-[rgb(var(--overlay)/0.08)] px-4 py-4 sm:flex-row sm:items-end sm:justify-between sm:px-5">
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-200">{t('bt.report.table.title')}</div>
          <div className="mt-1 text-[12px] text-ink-100">{t('bt.report.table.hint')}</div>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <TableStat label={t('bt.report.tab.trades')} value={String(agg.total)} />
          {agg.winRate != null && <TableStat label={t('bt.report.winRate')} value={`${agg.winRate.toFixed(0)}%`} />}
          {agg.avgRr != null && <TableStat label={t('bt.report.table.avgRR')} value={agg.avgRr.toFixed(2)} />}
          <TableStat label={t('bt.report.table.net')} value={fmtVal(agg.net)} color={toneOf(agg.net)} strong />
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left [&_tr>*:first-child]:pl-4">
        <thead>
          <tr className="border-b border-[rgb(var(--overlay)/0.08)] bg-[rgb(var(--overlay)/0.018)] text-[9.5px] uppercase tracking-[0.14em] text-ink-200">
            <Th field="num" label="#" sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />
            <Th field="date" label={t('bt.report.table.date')} sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />
            <Th field="symbol" label={t('bt.report.table.symbol')} sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />
            <Th field="side" label={t('bt.report.table.side')} sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />
            <Th field="session" label={t('bt.report.table.session')} sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />
            <Th field="setup" label={t('bt.report.table.setup')} sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />
            <Th field="risk" label={t('bt.report.table.risk')} sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />
            <Th field="entry" label={t('bt.report.table.entry')} sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />
            <Th field="exit" label={t('bt.report.table.exit')} sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />
            <Th field="rr" label="R/R" sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />
            <Th field="result" label={t('bt.report.table.result')} align="center" sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />
            <Th field="value" label={unit === 'R' ? 'R' : 'P&L'} align="right" sortBy={sortBy} sortDir={sortDir} onSort={toggleSort} />
            <th className="w-12 py-2" />
          </tr>
        </thead>
        <tbody>
          {sorted.map((tr) => {
            const v = valueOf(tr)
            const closed = tr.status === 'closed'
            const meta = resultMeta[tr.effectiveResult ?? 'be'] ?? resultMeta.be
            const shots = tr.screenshots?.length ?? 0
            return (
              <tr
                key={tr.id}
                onClick={() => onView(tr)}
                className="group cursor-pointer border-b border-[rgb(var(--overlay)/0.065)] text-[12.5px] transition-[background-color,box-shadow] last:border-0 hover:bg-[rgb(var(--overlay)/0.035)] hover:shadow-[inset_2px_0_0_0_var(--color-accent)]"
              >
                <td className="py-2.5 pr-3 font-mono text-[12px] text-ink-100">#{numbers.get(tr.id) ?? '?'}</td>
                <td className="py-2.5 pr-3 whitespace-nowrap text-ink-100">{fmtDate(tr.date, lang)}</td>
                <td className="py-2.5 pr-3">
                  <span className="inline-flex items-center gap-2">
                    <TickerLogo symbol={tr.symbol} size={18} />
                    <span className="font-medium text-ink-50">{tr.symbol}</span>
                    {shots > 0 && (
                      <span className="inline-flex items-center gap-0.5 text-[11px] text-ink-100" title={`${shots}`}>
                        <ImageIcon size={11} />
                        {shots}
                      </span>
                    )}
                  </span>
                </td>
                <td className="py-2.5 pr-3">
                  <span className={['inline-flex items-center gap-1.5 text-[12.5px] font-medium', tr.side === 'long' ? 'text-up' : 'text-down'].join(' ')}>
                    <span className={['flex h-5 w-5 items-center justify-center rounded', tr.side === 'long' ? 'bg-up/10' : 'bg-down/10'].join(' ')}>
                      {tr.side === 'long' ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
                    </span>
                    {tr.side === 'long' ? t('bt.modal.long') : t('bt.modal.short')}
                  </span>
                </td>
                <td className="py-2.5 pr-3">
                  {tr.session ? (
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[rgb(var(--overlay)/0.07)] px-2 py-1 text-[11.5px] text-ink-100">
                      <SessionSwatch session={tr.session} />
                      {t(`session.${tr.session}`)}
                    </span>
                  ) : (
                    <span className="text-ink-100">—</span>
                  )}
                </td>
                <td className="py-2.5 pr-3">
                  {tr.setup ? (
                    <span className="inline-flex rounded-md border border-[rgb(var(--overlay)/0.07)] px-2 py-0.5 text-[11.5px] text-ink-100">{tr.setup}</span>
                  ) : (
                    <span className="text-ink-100">—</span>
                  )}
                </td>
                <td className="py-2.5 pr-3 font-mono text-[12.5px] text-ink-100">{tr.riskPct != null ? `${tr.riskPct.toFixed(2)}%` : <span className="text-ink-100">—</span>}</td>
                <td className="py-2.5 pr-3 font-mono text-[12.5px] text-ink-50">{tr.entry != null ? tr.entry.toLocaleString(localeOf(lang)) : <span className="text-ink-100">—</span>}</td>
                <td className="py-2.5 pr-3 font-mono text-[12.5px] text-ink-50">{tr.exit != null ? tr.exit.toLocaleString(localeOf(lang)) : <span className="text-ink-100">—</span>}</td>
                <td className="py-2.5 pr-3 font-mono text-[12.5px] text-ink-50">{tr.rr != null ? `${tr.rr.toFixed(2)}R` : <span className="text-ink-100">—</span>}</td>
                <td className="py-2.5 pr-3 text-center">
                  {closed ? (
                    <span className={['inline-flex items-center justify-center rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em]', meta.cls].join(' ')}>{meta.label}</span>
                  ) : (
                    <span className="inline-flex items-center justify-center rounded-md bg-accent-soft px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-accent">{t('bt.report.table.open')}</span>
                  )}
                </td>
                <td className="py-2.5 pr-3 text-right font-mono text-[13px] font-medium tabular-nums" style={{ color: closed ? toneOf(v) : 'var(--color-ink-400)' }}>
                  {closed ? fmtVal(v) : '—'}
                </td>
                <td className="py-2.5 pl-1 pr-1">
                  <div className="flex items-center justify-end gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); onView(tr) }}
                      aria-label={t('bt.openSet')}
                      className="flex h-6 w-6 items-center justify-center rounded-md text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.06)] hover:text-ink-50"
                    >
                      <Maximize2 size={13} />
                    </button>
                    <QuickMenu<'edit' | 'delete'>
                      trigger={
                        <span className="flex h-6 w-6 items-center justify-center rounded-md text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.06)] hover:text-ink-50">
                          <MoreHorizontal size={13} />
                        </span>
                      }
                      current={null}
                      align="right"
                      width={150}
                      options={[
                        { value: 'edit', label: <span className="flex items-center gap-2 text-ink-100"><Pencil size={12} /> {t('common.edit')}</span> },
                        { value: 'delete', label: <span className="flex items-center gap-2 text-down"><Trash2 size={12} /> {t('common.delete')}</span> },
                      ]}
                      onSelect={(v2) => (v2 === 'edit' ? onEdit(tr) : onDelete(tr.id))}
                    />
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
        </table>
      </div>
    </div>
  )
}

function Th({
  field,
  label,
  align = 'left',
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
  const justify = align === 'right' ? 'justify-end' : align === 'center' ? 'justify-center' : 'justify-start'
  return (
    <th className="py-2 pr-3 font-medium">
      <button
        type="button"
        onClick={() => onSort(field)}
        className={['group inline-flex w-full items-center gap-1 text-[9.5px] uppercase tracking-[0.16em] transition-colors', justify, active ? 'text-ink-50' : 'text-ink-100 hover:text-ink-100'].join(' ')}
      >
        {label}
        {active ? (
          sortDir === 'asc' ? <ArrowUp size={10} /> : <ArrowDown size={10} />
        ) : (
          <ArrowDown size={10} className="opacity-0 transition-opacity group-hover:opacity-30" />
        )}
      </button>
    </th>
  )
}

function TableStat({
  label,
  value,
  color,
  strong = false,
}: {
  label: string
  value: string
  color?: string
  strong?: boolean
}) {
  return (
    <div className="min-w-0">
      <div className="text-[8.5px] font-semibold uppercase tracking-[0.12em] text-ink-300">{label}</div>
      <div
        className={['mt-0.5 font-mono tabular-nums', strong ? 'text-[14px] font-semibold' : 'text-[12px] font-medium'].join(' ')}
        style={color ? { color } : undefined}
      >
        {value}
      </div>
    </div>
  )
}
