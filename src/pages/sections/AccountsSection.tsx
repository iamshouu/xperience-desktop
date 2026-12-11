import { isReadonlyDemo } from '../../lib/demoSession'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, Pencil, Plus, Trash2 } from 'lucide-react'
import AccountEditModal from '../../components/AccountEditModal'
import EmptyInscription from '../../components/EmptyInscription'
import ConfirmDialog from '../../components/ConfirmDialog'
import BrokerLogo from '../../components/BrokerLogo'
import SectionHeader from '../../components/SectionHeader'
import { useT } from '../../hooks/useT'
import { useTrades } from '../../hooks/useTrades'
import { useAccountsQuery } from '../../hooks/useAccounts'
import { useProfile } from '../../hooks/useProfile'
import { pnlFor } from '../../hooks/useDashboardData'
import { formatMoney, type Currency } from '../../lib/profile'
import {
  ACCOUNT_STATUSES,
  deleteAccount,
  isAccountCapitalActive,
  updateAccount,
  type Account,
  type AccountStatus,
} from '../../lib/accounts'
import { detectBroker, getBroker } from '../../lib/brokers'
import { catchWrite } from '../../lib/reportError'

const STATUSES: readonly AccountStatus[] = ACCOUNT_STATUSES

interface AccountSummary {
  count: number
  wins: number
  losses: number
  balance: number
  payouts: number
  grossProfit: number
  grossLoss: number
}

function AccountsSkeleton() {
  return (
    <div className="mt-7 animate-pulse" aria-hidden>
      <div className="flex flex-wrap gap-x-10 gap-y-4 border-b border-[rgb(var(--overlay)/0.08)] pb-5">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="space-y-2">
            <div className="h-2.5 w-16 rounded bg-[rgb(var(--overlay)/0.06)]" />
            <div className="h-4 w-24 rounded bg-[rgb(var(--overlay)/0.08)]" />
          </div>
        ))}
      </div>
      <div className="mt-6 grid grid-cols-1 gap-3.5 sm:grid-cols-[repeat(auto-fill,minmax(300px,360px))]">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-[330px] rounded-xl border border-[rgb(var(--overlay)/0.06)] bg-[var(--color-card)]" />
        ))}
      </div>
    </div>
  )
}

export default function AccountsSection() {
  const { t } = useT()
  const { accounts, loading } = useAccountsQuery()
  const trades = useTrades()
  const [profile] = useProfile()
  const currency = profile.currency

  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<Account | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<Account | null>(null)

  const summaries = useMemo(() => {
    const map = new Map<string, AccountSummary>()
    const accountById = new Map(accounts.map((account) => [account.id, account]))
    for (const a of accounts)
      map.set(a.id, {
        count: 0,
        wins: 0,
        losses: 0,
        balance: a.capital,
        payouts: (a.payouts ?? []).reduce((s, p) => s + p.amount, 0),
        grossProfit: 0,
        grossLoss: 0,
      })
    for (const tr of trades) {
      if (!tr.accountId) continue
      const s = map.get(tr.accountId)
      const a = accountById.get(tr.accountId)
      if (!s || !a) continue
      s.count++
      if (tr.status !== 'closed') continue

      if (tr.effectiveResult === 'win') s.wins++
      if (tr.effectiveResult === 'lose') s.losses++
      const pnl = pnlFor(tr, a.capital)
      if (pnl == null) continue
      s.balance += pnl
      if (pnl > 0) s.grossProfit += pnl
      if (pnl < 0) s.grossLoss += Math.abs(pnl)
    }
    return map
  }, [accounts, trades])

  const totals = useMemo(() => {
    let capital = 0
    let balance = 0
    let count = 0
    let payouts = 0
    for (const a of accounts) {
      const s = summaries.get(a.id)
      count += s ? s.count : 0
      payouts += s ? s.payouts : 0
      if (!isAccountCapitalActive(a.status)) continue
      capital += a.capital
      balance += s ? s.balance : a.capital
    }
    return { capital, balance, pnl: balance - capital, count, payouts }
  }, [accounts, summaries])

  const changeStatus = (account: Account, status: AccountStatus) => {
    if (status === account.status) return
    updateAccount(account.id, { status }).catch(catchWrite('account.status'))
  }

  return (
    <div className="pt-14 pb-6">
      <SectionHeader
        title={t('acc.title')}
        actions={(
          <>
                    <button
            type="button"
            onClick={() => setCreating(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-ink-50 px-4 py-2 text-[12.5px] font-medium text-ink-950 transition-colors hover:bg-white [[data-theme=light]_&]:hover:bg-ink-50" disabled={isReadonlyDemo()}
          >
            <Plus size={14} /> {t('acc.new')}
          </button>
          </>
        )}
      />      {loading ? (
        <AccountsSkeleton />
      ) : accounts.length === 0 ? (
        <EmptyInscription title={t('acc.empty.title')} desc={t('acc.empty.desc')} />
      ) : (
        <>
          <div className="mb-7 flex flex-wrap items-end gap-x-10 gap-y-4 border-b border-[rgb(var(--overlay)/0.08)] pb-5">
            <StripStat label={t('acc.summary.accounts')} value={String(accounts.length)} />
            <StripStat label={t('acct.col.capital')} value={formatMoney(totals.capital, currency, { compact: true })} />
            <StripStat
              label={t('acc.balance')}
              value={formatMoney(totals.balance, currency, { compact: true })}
              tone={totals.balance > totals.capital ? 'up' : totals.balance < totals.capital ? 'down' : undefined}
            />
            <StripStat
              label={t('acc.summary.netPnl')}
              value={`${totals.pnl >= 0 ? '+' : '−'}${formatMoney(Math.abs(totals.pnl), currency, { compact: true })}`}
              tone={totals.pnl > 0 ? 'up' : totals.pnl < 0 ? 'down' : undefined}
            />
            {totals.payouts > 0 && (
              <StripStat
                label={t('acct.col.payouts')}
                value={formatMoney(totals.payouts, currency, { compact: true })}
              />
            )}
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-[repeat(auto-fill,minmax(300px,360px))]">
              {accounts.map((a) => {
                const s = summaries.get(a.id) ?? {
                  count: 0,
                  wins: 0,
                  losses: 0,
                  balance: a.capital,
                  payouts: 0,
                  grossProfit: 0,
                  grossLoss: 0,
                }
                const pnl = s.balance - a.capital
                const tone = pnl > 0 ? 'up' : pnl < 0 ? 'down' : undefined
                return (
                  <AccountCard
                    key={a.id}
                    account={a}
                    balance={s.balance}
                    pnl={pnl}
                    tone={tone}
                    count={s.count}
                    wins={s.wins}
                    losses={s.losses}
                    grossProfit={s.grossProfit}
                    grossLoss={s.grossLoss}
                    payouts={s.payouts}
                    currency={currency}
                    t={t}
                    onStatus={(st) => changeStatus(a, st)}
                    onEdit={() => setEditing(a)}
                    onDelete={() => setConfirmDelete(a)}
                  />
                )
              })}
          </div>
        </>
      )}

      <AccountEditModal
        open={creating || editing !== null}
        account={editing}
        currency={currency}
        onClose={() => {
          setCreating(false)
          setEditing(null)
        }}
      />
      <ConfirmDialog
        open={confirmDelete !== null}
        tone="danger"
        title={t('confirm.delete.acct.title')}
        message={
          confirmDelete
            ? t('confirm.delete.acct.body', {
                name: confirmDelete.name,
                status: t(`acct.status.${confirmDelete.status}`),
              })
            : undefined
        }
        confirmLabel={t('common.delete')}
        onConfirm={() => {
          if (confirmDelete) deleteAccount(confirmDelete.id).catch(catchWrite('account.delete'))
          setConfirmDelete(null)
        }}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  )
}

function StripStat({ label, value, tone }: { label: string; value: string; tone?: 'up' | 'down' }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[9.5px] font-medium uppercase tracking-[0.16em] text-ink-100">{label}</span>
      <span
        className={[
          'font-mono text-[18px] leading-none tracking-tight tabular-nums',
          tone === 'up' ? 'text-up' : tone === 'down' ? 'text-down' : 'text-ink-50',
        ].join(' ')}
      >
        {value}
      </span>
    </div>
  )
}

function AccountCard({
  account,
  balance,
  pnl,
  tone,
  count,
  wins,
  losses,
  grossProfit,
  grossLoss,
  payouts,
  currency,
  onStatus,
  onEdit,
  onDelete,
  t,
}: {
  account: Account
  balance: number
  pnl: number
  tone?: 'up' | 'down'
  count: number
  wins: number
  losses: number
  grossProfit: number
  grossLoss: number
  payouts: number
  currency: Currency
  onStatus: (status: AccountStatus) => void
  onEdit: () => void
  onDelete: () => void
  t: (k: string) => string
}) {
  const brokerMeta = getBroker(account.broker) ?? detectBroker(account.name)
  const moneyTone = tone === 'up' ? 'text-up' : tone === 'down' ? 'text-down' : 'text-ink-50'
  const decided = wins + losses
  const winRate = decided > 0 ? (wins / decided) * 100 : null
  const returnPct = account.capital > 0 ? (pnl / account.capital) * 100 : null
  const profitPct = account.capital > 0 ? (grossProfit / account.capital) * 100 : null
  const lossPct = account.capital > 0 ? (grossLoss / account.capital) * 100 : null

  return (
    <article className="relative min-w-0 w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] p-4 shadow-[0_16px_38px_-34px_rgba(0,0,0,0.68)] transition-none">
      <header className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--color-border)] bg-[var(--color-popover)]">
            {brokerMeta ? <BrokerLogo broker={brokerMeta} size={25} /> : <span className="font-mono text-[11px] font-semibold text-ink-100">XP</span>}
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-[16px] font-semibold tracking-[-0.02em] text-ink-50" title={account.name}>{account.name}</h2>
            <div className="mt-0.5 flex items-center gap-2">
              {isReadonlyDemo() ? <span className="text-[12px] text-ink-100">{t(`acct.status.${account.status}`)}</span> : <StatusSelect value={account.status} onChange={onStatus} />}
              <span className="font-mono text-[10.5px] text-ink-100">{formatMoney(account.capital, currency, { compact: true })}</span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onEdit}
            title={t('common.edit')}
            aria-label={t('common.edit')}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-transparent text-ink-100 transition-colors hover:border-[var(--color-border)] hover:bg-[var(--color-popover)] hover:text-ink-50" disabled={isReadonlyDemo()}
          >
            <Pencil size={14} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            onClick={onDelete}
            title={t('common.delete')}
            aria-label={t('common.delete')}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-transparent text-ink-100 transition-colors hover:border-down/25 hover:bg-down/10 hover:text-down" disabled={isReadonlyDemo()}
          >
            <Trash2 size={14} strokeWidth={1.75} />
          </button>
        </div>
      </header>

      <div className="mt-6 grid grid-cols-2 gap-4">
        <div>
          <div className="text-[10.5px] font-medium text-ink-100">{t('acc.currentBalance')}</div>
          <div className={['mt-1.5 font-mono text-[23px] font-semibold leading-none tracking-[-0.035em] tabular-nums', moneyTone].join(' ')}>
            {formatMoney(balance, currency)}
          </div>
        </div>
        <div className="text-right">
          <div className="text-[10.5px] font-medium text-ink-100">{t('acc.netPnl')}</div>
          <div className={['mt-1.5 font-mono text-[15px] font-semibold leading-none tabular-nums', moneyTone].join(' ')}>
            {formatSignedMoney(pnl, currency)}
          </div>
          <div className={['mt-1 font-mono text-[10.5px] tabular-nums', moneyTone].join(' ')}>
            {formatSignedPercent(returnPct)}
          </div>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 border-y border-[var(--color-border)]">
        <AccountMetric label={t('acc.tradesCount')} value={String(count)} />
        <AccountMetric label={t('acc.winRate')} value={winRate == null ? '0%' : `${winRate.toFixed(0)}%`} />
        <AccountMetric
          label={t('wpf.grossProfit')}
          value={grossProfit > 0 ? `+${formatMoney(grossProfit, currency, { compact: true })}` : formatMoney(0, currency, { compact: true })}
          detail={formatSignedPercent(profitPct, true)}
          tone="up"
        />
        <AccountMetric
          label={t('wpf.grossLoss')}
          value={grossLoss > 0 ? `−${formatMoney(grossLoss, currency, { compact: true })}` : formatMoney(0, currency, { compact: true })}
          detail={formatSignedPercent(lossPct == null ? null : -lossPct)}
          tone="down"
        />
      </div>

      <div className="mt-3.5 flex items-center justify-between gap-4 text-[11px]">
        <span className="text-ink-100">{t('acc.payoutsTotal')}</span>
        <span className="font-mono tabular-nums text-ink-50">{payouts > 0 ? formatMoney(payouts, currency, { compact: true }) : '0'}</span>
      </div>
    </article>
  )
}

function AccountMetric({
  label,
  value,
  detail,
  tone,
}: {
  label: string
  value: string
  detail?: string
  tone?: 'up' | 'down'
}) {
  const toneClass = tone === 'up' ? 'text-up' : tone === 'down' ? 'text-down' : 'text-ink-50'
  return (
    <div className="min-w-0 border-b border-[var(--color-border)] px-3 py-3.5 odd:pl-0 even:border-l even:border-[var(--color-border)] even:pr-0 [&:nth-last-child(-n+2)]:border-b-0">
      <div className="truncate text-[10.5px] font-medium text-ink-100">{label}</div>
      <div className={['mt-1.5 truncate font-mono text-[14px] font-semibold leading-none tabular-nums', toneClass].join(' ')}>{value}</div>
      {detail && <div className={['mt-1 font-mono text-[10.5px] tabular-nums', toneClass].join(' ')}>{detail}</div>}
    </div>
  )
}

function formatSignedMoney(value: number, currency: Currency): string {
  if (value === 0) return formatMoney(0, currency, { compact: true })
  return `${value > 0 ? '+' : '−'}${formatMoney(Math.abs(value), currency, { compact: true })}`
}

function formatSignedPercent(value: number | null, forcePositive = false): string {
  if (value == null || !Number.isFinite(value)) return '0.00%'
  if (value === 0) return '0.00%'
  const sign = forcePositive || value > 0 ? '+' : '−'
  return `${sign}${Math.abs(value).toFixed(2)}%`
}

function StatusSelect({
  value,
  onChange,
}: {
  value: AccountStatus
  onChange: (status: AccountStatus) => void
}) {
  const { t } = useT()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={ref} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-popover)] px-2.5 py-1 text-[11.5px] text-ink-100 transition-colors hover:border-[var(--color-ink-500)] hover:text-ink-50"
      >
        {t(`acct.status.${value}`)}
        <ChevronDown size={12} className={['text-ink-100 transition-transform', open ? 'rotate-180' : ''].join(' ')} />
      </button>
      {open && (
        <div className="absolute left-0 top-[calc(100%+6px)] z-30 w-[184px] rounded-lg border border-[rgb(var(--overlay)/0.1)] bg-[var(--color-popover)] p-1 shadow-[0_20px_50px_-20px_rgba(0,0,0,0.6)]">
          {STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => {
                onChange(s)
                setOpen(false)
              }}
              className="flex w-full items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-left text-[12.5px] text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.05)]"
            >
              <span>{t(`acct.status.${s}`)}</span>
              {value === s && <Check size={13} className="shrink-0 text-accent" />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
