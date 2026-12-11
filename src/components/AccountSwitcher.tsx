import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronDown, Layers, Settings2, Wallet } from 'lucide-react'
import { useAccountsQuery } from '../hooks/useAccounts'
import { useActiveAccount } from '../hooks/useActiveAccount'
import { useProfile } from '../hooks/useProfile'
import { useT } from '../hooks/useT'
import { isAccountOpenForTrading, type Account } from '../lib/accounts'
import { getBroker, detectBroker, type BrokerMeta } from '../lib/brokers'
import BrokerLogo from './BrokerLogo'
import { formatMoney } from '../lib/profile'

const PANEL_W = 248
const PANEL_GAP = 6
const VIEWPORT_MARGIN = 8
const PANEL_FALLBACK_H = 380

type PanelPosition = {
  left: number
  top: number
  placement: 'top' | 'bottom'
}

type AccountRowProps = {
  id: string | null
  name: string
  sub: string
  capital: number | null
  broker?: BrokerMeta | null
  activeId: string | null
  currency: Parameters<typeof formatMoney>[1]
  onSelect: (id: string | null) => void
}

function AccountRow({
  id,
  name,
  sub,
  capital,
  broker,
  activeId,
  currency,
  onSelect,
}: AccountRowProps) {
  const isActive = activeId === id
  return (
    <button
      type="button"
      onClick={() => onSelect(id)}
      className={[
        'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors',
        isActive ? 'bg-secondary' : 'hover:bg-[rgb(var(--overlay)/0.05)]',
      ].join(' ')}
    >
      {broker ? (
        <BrokerLogo broker={broker} size={28} />
      ) : (
        <span
          className={[
            'flex h-7 w-7 shrink-0 items-center justify-center rounded-md',
            isActive ? 'bg-[rgb(var(--overlay)/0.1)] text-ink-50' : 'bg-[rgb(var(--overlay)/0.05)] text-ink-100',
          ].join(' ')}
        >
          {id === null ? <Layers size={14} /> : <Wallet size={14} />}
        </span>
      )}
      <span className="flex min-w-0 flex-col leading-tight">
        <span className={['truncate text-[12.5px] font-medium', isActive ? 'text-ink-50' : 'text-ink-100'].join(' ')}>
          {name}
        </span>
        <span className="truncate text-[10px] text-ink-100">{sub}</span>
      </span>
      {capital != null && (
        <span className="ml-auto shrink-0 font-mono text-[11px] text-ink-100">
          {formatMoney(capital, currency, { compact: true })}
        </span>
      )}
      {isActive && <Check size={13} className="ml-auto shrink-0 text-ink-50" />}
    </button>
  )
}

export default function AccountSwitcher() {
  const { t } = useT()
  const navigate = useNavigate()
  const { accounts, loading: accountsLoading } = useAccountsQuery()
  const [activeId, setActiveId] = useActiveAccount()
  const [profile] = useProfile()
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<PanelPosition>({ left: 0, top: 0, placement: 'bottom' })

  const tradableAccounts = useMemo(
    () => accounts.filter(isAccountOpenForTrading),
    [accounts],
  )
  const active = activeId ? tradableAccounts.find((account) => account.id === activeId) ?? null : null
  const displayAccount = active ?? (tradableAccounts.length === 1 ? tradableAccounts[0] : null)

  useEffect(() => {
    if (!accountsLoading && activeId != null && !tradableAccounts.some((account) => account.id === activeId)) {
      setActiveId(null)
    }
  }, [accountsLoading, activeId, setActiveId, tradableAccounts])

  const recompute = () => {
    const r = triggerRef.current?.getBoundingClientRect()
    if (!r) return
    const panelHeight = Math.min(
      panelRef.current?.getBoundingClientRect().height || PANEL_FALLBACK_H,
      window.innerHeight - VIEWPORT_MARGIN * 2,
    )
    const left = Math.max(
      VIEWPORT_MARGIN,
      Math.min(window.innerWidth - PANEL_W - VIEWPORT_MARGIN, r.right - PANEL_W),
    )
    const spaceBelow = window.innerHeight - r.bottom - VIEWPORT_MARGIN
    const spaceAbove = r.top - VIEWPORT_MARGIN
    const placement = spaceBelow < panelHeight + PANEL_GAP && spaceAbove > spaceBelow
      ? 'top'
      : 'bottom'
    const maxTop = Math.max(VIEWPORT_MARGIN, window.innerHeight - panelHeight - VIEWPORT_MARGIN)
    const preferredTop = placement === 'top'
      ? r.top - PANEL_GAP - panelHeight
      : r.bottom + PANEL_GAP
    const top = Math.max(VIEWPORT_MARGIN, Math.min(maxTop, preferredTop))

    setPos({ left, top, placement })
  }
  useLayoutEffect(() => {
    if (open) recompute()
  }, [open])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (panelRef.current?.contains(e.target as Node)) return
      if (triggerRef.current?.contains(e.target as Node)) return
      setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', recompute)
    window.addEventListener('scroll', recompute, true)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', recompute)
      window.removeEventListener('scroll', recompute, true)
    }
  }, [open])

  if (accounts.length === 0) return null

  const label = displayAccount ? displayAccount.name : t('cal.allAccounts')
  const selectAccount = (id: string | null) => {
    setActiveId(id)
    setOpen(false)
  }

  const panel = (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={panelRef}
          initial={{ opacity: 0, y: pos.placement === 'top' ? 6 : -6, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: pos.placement === 'top' ? 6 : -6, scale: 0.98 }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          className="fixed z-[95] max-h-[calc(100dvh-1rem)] overflow-y-auto overscroll-contain rounded-xl border border-[var(--color-border)] bg-[var(--color-popover)] p-1.5 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.85)]"
          style={{
            left: pos.left,
            top: pos.top,
            width: PANEL_W,
            transformOrigin: pos.placement === 'top' ? 'bottom' : 'top',
          }}
        >
          <div className="mb-1 px-2 pt-1 text-[9.5px] uppercase tracking-[0.16em] text-ink-100">
            {t('acc.switcher.scope')}
          </div>
          <AccountRow
            id={null}
            name={t('cal.allAccounts')}
            sub={t('acc.switcher.allHint')}
            capital={null}
            activeId={activeId}
            currency={profile.currency}
            onSelect={selectAccount}
          />
          <div className="my-1 h-px bg-[rgb(var(--overlay)/0.06)]" />
          <div className="max-h-[260px] overflow-y-auto">
            {tradableAccounts.map((a) => (
              <AccountRow
                key={a.id}
                id={a.id}
                name={a.name}
                sub={t(`acct.status.${a.status}`)}
                capital={a.capital}
                broker={getBroker(a.broker) ?? detectBroker(a.name)}
                activeId={activeId}
                currency={profile.currency}
                onSelect={selectAccount}
              />
            ))}
          </div>
          <div className="my-1 h-px bg-[rgb(var(--overlay)/0.06)]" />
          <button
            type="button"
            onClick={() => { setOpen(false); void navigate('/app/accounts') }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.05)] hover:text-ink-50"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[rgb(var(--overlay)/0.05)]">
              <Settings2 size={14} />
            </span>
            <span className="text-[12.5px] font-medium">{t('acc.switcher.manage')}</span>
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  )

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        title={t('acc.switcher.scope')}
        className={[
          'xp-control flex items-center gap-2.5 rounded-full border bg-[var(--color-card)] px-4 py-2.5 transition-colors hover:bg-[var(--color-popover)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--overlay)/0.25)]',
          open ? 'border-[var(--color-ink-500)]' : 'border-[var(--color-border)]',
        ].join(' ')}
      >
        <AccountGlyph account={displayAccount} />
        <span className="max-w-[140px] truncate text-[14px] font-medium leading-none text-ink-100">{label}</span>
        {displayAccount && (
          <span className="hidden font-mono text-[12px] leading-none text-ink-100 sm:inline">
            {formatMoney(displayAccount.capital, profile.currency, { compact: true })}
          </span>
        )}
        <ChevronDown
          size={13}
          className={['shrink-0 text-ink-100 transition-transform duration-200', open ? 'rotate-180' : ''].join(' ')}
        />
      </button>
      {typeof document !== 'undefined' ? createPortal(panel, document.body) : panel}
    </>
  )
}

function AccountGlyph({ account }: { account: Account | null }) {
  if (account) {
    const broker = getBroker(account.broker) ?? detectBroker(account.name)
    if (broker) return <BrokerLogo broker={broker} size={broker.id === 'bybit' ? 16 : 18} />
    return <Wallet size={14} className="shrink-0 text-accent" />
  }
  return <Layers size={14} className="shrink-0 text-ink-100" />
}
