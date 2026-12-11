import { isReadonlyDemo } from '../lib/demoSession'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronDown, Plus, Trash2, Wallet, X } from 'lucide-react'
import {
  ACCOUNT_STATUSES,
  addAccount,
  addPayout,
  deletePayout,
  updateAccount,
  type Account,
  type AccountStatus,
  type Payout,
} from '../lib/accounts'
import { formatMoney, type Currency } from '../lib/profile'
import { localDateKey } from '../lib/date'
import { useT } from '../hooks/useT'
import { useFocusTrap } from '../hooks/useFocusTrap'
import DatePicker from './DatePicker'
import BrokerLogo from './BrokerLogo'
import { BROKERS, getBroker } from '../lib/brokers'

interface Props {
  open: boolean
  account: Account | null
  currency: Currency
  onClose: () => void
  onCreated?: (account: Account) => void
}

const STATUSES: readonly AccountStatus[] = ACCOUNT_STATUSES
const editableStatus = (status: AccountStatus): AccountStatus => status === 'pending-payout' ? 'funded' : status

const MONTHS = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек']
function fmtDate(iso: string) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`
}
const todayIso = () => localDateKey()

export default function AccountEditModal({
  open: requestedOpen,
  account,
  currency,
  onClose,
  onCreated,
}: Props) {
  const open = requestedOpen && !isReadonlyDemo()
  const { t } = useT()
  const dialogRef = useRef<HTMLDivElement>(null)
  const statusMenuRef = useRef<HTMLDivElement>(null)
  useFocusTrap(dialogRef, open)
  const [name, setName] = useState('')
  const [status, setStatus] = useState<AccountStatus>('live')
  const [capital, setCapital] = useState('')
  // null = act 1 (firm picker not yet resolved); '' = explicit Personal; id = picked firm
  const [broker, setBroker] = useState<string | null>(null)
  const [payoutAmount, setPayoutAmount] = useState('')
  const [payoutDate, setPayoutDate] = useState(todayIso())
  const [payoutNote, setPayoutNote] = useState('')
  const [payouts, setPayouts] = useState<Payout[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [statusOpen, setStatusOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    // Seed the form after React commits the opening frame. The dialog starts at
    // opacity 0, so the values are ready before they become visible, without a
    // synchronous effect-driven render cascade.
    const timer = window.setTimeout(() => {
      if (account) {
        setName(account.name)
        setStatus(editableStatus(account.status))
        setCapital(String(account.capital))
        setBroker(account.broker ?? '')
        setPayouts(account.payouts ?? [])
      } else {
        setName('')
        setStatus('live')
        setCapital('')
        setBroker(null)
        setPayouts([])
      }
      setPayoutAmount('')
      setPayoutDate(todayIso())
      setPayoutNote('')
      setSaving(false)
      setError(null)
      setStatusOpen(false)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [open, account])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (statusOpen) setStatusOpen(false)
      else onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose, statusOpen])

  useEffect(() => {
    if (!open || !statusOpen) return
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!statusMenuRef.current?.contains(event.target as Node)) setStatusOpen(false)
    }
    document.addEventListener('pointerdown', closeOnOutsideClick)
    return () => document.removeEventListener('pointerdown', closeOnOutsideClick)
  }, [open, statusOpen])

  const isCreate = account === null
  const firm = broker ? getBroker(broker) : null
  const capNum = parseFloat(capital.replace(',', '.'))
  const capValid = Number.isFinite(capNum)

  const handleSave = async (e: FormEvent) => {
    e.preventDefault()
    if (saving) return
    const trimmed = name.trim()
    if (!trimmed) return
    const cap = parseFloat(capital.replace(',', '.'))
    const brokerValue = broker ?? ''
    setSaving(true)
    setError(null)
    try {
      if (account) {
        await updateAccount(account.id, {
          name: trimmed,
          status,
          capital: Number.isFinite(cap) ? cap : 0,
          broker: brokerValue,
        })
      } else {
        const created = await addAccount({
          name: trimmed,
          status,
          capital: Number.isFinite(cap) ? cap : 0,
          broker: brokerValue || undefined,
        })
        onCreated?.(created)
      }
      onClose()
    } catch (err) {
      setError(t('common.saveFailed'))
      console.error('[account.save] failed:', err)
    } finally {
      setSaving(false)
    }
  }

  const handleAddPayout = async () => {
    if (!account) return
    const amt = parseFloat(payoutAmount.replace(',', '.'))
    if (!Number.isFinite(amt) || amt <= 0) return
    setError(null)
    try {
      const created = await addPayout({ ...account, payouts }, {
        amount: amt,
        date: payoutDate || todayIso(),
        note: payoutNote.trim() || undefined,
      })
      setPayouts((prev) => [...prev, created])
      setPayoutAmount('')
      setPayoutNote('')
      setPayoutDate(todayIso())
    } catch (err) {
      setError(t('common.saveFailed'))
      console.error('[account.addPayout] failed:', err)
    }
  }

  const handleRemovePayout = (id: string) => {
    if (!account) return
    const snapshot = payouts
    setPayouts((prev) => prev.filter((p) => p.id !== id))
    deletePayout({ ...account, payouts: snapshot }, id).catch((err) => {
      setPayouts(snapshot)
      setError(t('common.saveFailed'))
      console.error('[account.deletePayout] failed:', err)
    })
  }

  const totalPayout = payouts.reduce((s, p) => s + p.amount, 0)

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="acct-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 z-[55] bg-black/72"
          />
          <div className="pointer-events-none fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto px-4 py-10">
            <motion.div
              key="acct-modal"
              ref={dialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="account-editor-title"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-auto relative w-full max-w-[680px] overflow-visible rounded-2xl border border-[var(--color-border)] bg-[var(--color-card)] shadow-[0_28px_80px_-38px_rgba(0,0,0,0.72)]"
            >
              <div className="relative p-6 sm:p-7">
                <div className="mb-7 flex items-start justify-between gap-6">
                  <div>
                    <h2 id="account-editor-title" className="text-[28px] font-semibold leading-[1.05] tracking-[-0.035em] text-ink-50 sm:text-[30px]">
                      {broker === null ? t('aem.pickFirm') : isCreate ? t('aem.titleCreate') : t('aem.title')}
                    </h2>
                    <p className="mt-2 text-[13px] leading-relaxed text-ink-200">
                      {broker === null ? t('aem.pickFirmHint') : t('aem.fillHint')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink-200 transition-colors hover:bg-[var(--color-popover)] hover:text-ink-50"
                    aria-label={t('common.close')}
                  >
                    <X size={16} />
                  </button>
                </div>

                {broker === null ? (
                    <motion.div
                      key="act-grid"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                      className="grid grid-cols-1 gap-2 sm:grid-cols-2"
                    >
                      <button
                        type="button"
                        onClick={() => setBroker('')}
                        className="flex min-h-16 items-center gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-popover)] px-4 py-3 text-left transition-colors hover:border-[var(--color-ink-500)] focus:outline-none focus-visible:border-[var(--color-ring)]"
                      >
                        <span className="flex h-10 w-[72px] shrink-0 items-center justify-center">
                          <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] text-ink-100">
                            <Wallet size={20} strokeWidth={1.5} />
                          </span>
                        </span>
                        <span>
                          <span className="block text-[13.5px] font-semibold text-ink-50">{t('aem.personal')}</span>
                          <span className="mt-0.5 block text-[11.5px] text-ink-200">{t('aem.brokerNone')}</span>
                        </span>
                      </button>
                      {BROKERS.map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => setBroker(b.id)}
                          className="flex min-h-16 items-center gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-popover)] px-4 py-3 text-left transition-colors hover:border-[var(--color-ink-500)] focus:outline-none focus-visible:border-[var(--color-ring)]"
                        >
                          <span className="flex h-10 w-[72px] shrink-0 items-center justify-center"><BrokerLogo broker={b} size={b.id === 'bybit' ? 25 : 34} /></span>
                          <span className="truncate text-[13.5px] font-semibold text-ink-50">{b.name}</span>
                        </button>
                      ))}
                    </motion.div>
                  ) : (
                    <motion.form
                      key="act-form"
                      onSubmit={handleSave}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                    >
                      <div className="mb-5 flex items-center gap-3 border-y border-[var(--color-border)] py-3.5">
                        {firm ? (
                          <span className="flex h-10 w-[72px] shrink-0 items-center justify-center">
                            <BrokerLogo broker={firm} size={firm.id === 'bybit' ? 25 : 34} />
                          </span>
                        ) : (
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--color-border)] bg-[var(--color-popover)] text-ink-100">
                            <Wallet size={18} strokeWidth={1.5} />
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-[11.5px] font-medium text-ink-200">{t('aem.broker')}</div>
                          <div className="mt-0.5 truncate text-[15px] font-semibold text-ink-50">
                            {firm ? firm.name : t('aem.personal')}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setBroker(null)}
                          className="shrink-0 rounded-md border border-[var(--color-border)] bg-[var(--color-popover)] px-3 py-2 text-[12px] font-medium text-ink-100 transition-colors hover:text-ink-50"
                        >
                          {t('aem.change')}
                        </button>
                      </div>

                      <div className="mb-6 border-b border-[var(--color-border)] pb-4">
                          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4">
                            <div className="flex min-w-0 items-center gap-3">
                              {firm && <BrokerLogo broker={firm} size={24} />}
                              <span
                                className={[
                                  'truncate text-[13.5px] font-medium',
                                  name.trim() ? 'text-ink-50' : 'text-ink-100',
                                ].join(' ')}
                              >
                                {name.trim() || t('aem.previewName')}
                              </span>
                              <span className="shrink-0 rounded-md border border-[var(--color-border)] bg-transparent px-2 py-1 text-[10.5px] font-medium text-ink-100">
                                {t(`acct.status.${status}`)}
                              </span>
                            </div>
                            <span
                              className={[
                                'justify-self-end font-mono text-[13px] tabular-nums',
                                capValid ? 'text-ink-100' : 'text-ink-100',
                              ].join(' ')}
                            >
                              {capValid ? formatMoney(capNum, currency, { compact: true }) : '—'}
                            </span>
                          </div>
                      </div>

                      <div className="grid grid-cols-1 gap-x-4 gap-y-5 sm:grid-cols-2">
                        <Field label={t('aem.name')}>
                          <input
                            autoFocus
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            className={input}
                            placeholder={firm ? `${firm.name} 100K` : 'FTMO 100K'}
                          />
                        </Field>
                        <Field label={t('aem.capital')}>
                          <div className="relative">
                            <input
                              type="number"
                              step="any"
                              min={0}
                              value={capital}
                              onChange={(e) => setCapital(e.target.value)}
                              className={[
                                input,
                                'pr-12 font-mono tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none',
                              ].join(' ')}
                              placeholder="100000"
                            />
                            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[12px] text-ink-100">
                              {currency}
                            </span>
                          </div>
                        </Field>

                        <Field label={t('aem.status')} span={2}>
                          <div ref={statusMenuRef} className="relative">
                            <button
                              type="button"
                              aria-haspopup="listbox"
                              aria-expanded={statusOpen}
                              onClick={() => setStatusOpen((current) => !current)}
                              className="flex min-h-11 w-full items-center justify-between gap-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-popover)] px-3.5 py-2.5 text-left outline-none transition-colors hover:border-[var(--color-ink-500)] focus-visible:border-[var(--color-ring)]"
                            >
                              <span className="min-w-0">
                                <span className="inline-flex rounded-md border border-[var(--color-border)] bg-transparent px-2 py-1 text-[12px] font-semibold text-ink-50">
                                  {t(`acct.status.${status}`)}
                                </span>
                                <span className="ml-2.5 text-[11.5px] text-ink-200">
                                  {t(`acct.statusHint.${status}`)}
                                </span>
                              </span>
                              <ChevronDown
                                size={16}
                                className={['shrink-0 text-ink-200 transition-transform duration-150', statusOpen ? 'rotate-180' : ''].join(' ')}
                              />
                            </button>

                            {statusOpen && (
                              <div
                                role="listbox"
                                aria-label={t('aem.status')}
                                className="relative z-40 mt-2 max-h-[320px] overflow-y-auto rounded-lg border border-[var(--color-border)] bg-[var(--color-popover)] p-1.5 shadow-[0_18px_44px_-28px_rgba(0,0,0,0.72)] sm:absolute sm:inset-x-0 sm:top-[calc(100%+6px)] sm:mt-0 sm:max-h-[380px]"
                              >
                                {STATUSES.map((option) => {
                                  const active = option === status
                                  return (
                                    <button
                                      key={option}
                                      type="button"
                                      role="option"
                                      aria-selected={active}
                                      onClick={() => {
                                        setStatus(option)
                                        setStatusOpen(false)
                                      }}
                                      className={[
                                        'flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left transition-colors',
                                        active ? 'bg-[var(--color-card)]' : 'hover:bg-[var(--color-card)]',
                                      ].join(' ')}
                                    >
                                      <span className="flex h-5 w-5 shrink-0 items-center justify-center text-ink-100">
                                        {active && <Check size={14} strokeWidth={2} />}
                                      </span>
                                      <span className="min-w-0 flex-1">
                                        <span className="block text-[13px] font-semibold text-ink-50">{t(`acct.status.${option}`)}</span>
                                        <span className="mt-0.5 block text-[11.5px] text-ink-200">{t(`acct.statusHint.${option}`)}</span>
                                      </span>
                                    </button>
                                  )
                                })}
                              </div>
                            )}
                          </div>
                        </Field>
                      </div>

                      {!isCreate && (
                        <div className="mt-7 border-t border-[var(--color-border)] pt-6">
                          <div className="flex items-baseline justify-between">
                            <div className="text-[13px] font-semibold text-ink-50">
                              {t('aem.payouts')}
                            </div>
                            <div className="text-[11px] text-ink-100">
                              Σ <span className="font-mono text-ink-100">
                                {formatMoney(totalPayout, currency)}
                              </span>
                              <span className="ml-2 text-ink-100">·</span>
                              <span className="ml-2">{t('aem.count', { n: payouts.length })}</span>
                            </div>
                          </div>

                          {payouts.length > 0 && (
                            <div className="mt-4 space-y-1.5">
                              {payouts.map((p) => (
                                <div
                                  key={p.id}
                                  className="flex items-center justify-between gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-popover)] px-3 py-2"
                                >
                                  <div className="flex min-w-0 items-baseline gap-3">
                                    <span className="font-mono text-[13px] text-up">
                                      +{formatMoney(p.amount, currency)}
                                    </span>
                                    <span className="text-[11.5px] text-ink-100">{fmtDate(p.date)}</span>
                                    {p.note && (
                                      <span className="truncate text-[11.5px] text-ink-100">
                                        · {p.note}
                                      </span>
                                    )}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handleRemovePayout(p.id)}
                                    className="flex h-6 w-6 items-center justify-center rounded-md text-ink-100 transition-colors hover:bg-down/10 hover:text-down"
                                    title={t('aem.removePayout')}
                                  >
                                    <Trash2 size={12} strokeWidth={1.75} />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}

                          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-[140px_1fr_150px_auto] sm:items-center">
                            <input
                              type="number"
                              step="any"
                              value={payoutAmount}
                              onChange={(e) => setPayoutAmount(e.target.value)}
                              placeholder={t('aem.amount')}
                              className={[input, '[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none'].join(' ')}
                            />
                            <input
                              type="text"
                              value={payoutNote}
                              onChange={(e) => setPayoutNote(e.target.value)}
                              placeholder={t('aem.notePlaceholder')}
                              className={input}
                            />
                            <DatePicker value={payoutDate} onChange={setPayoutDate} max={todayIso()} />
                            <button
                              type="button"
                              onClick={handleAddPayout}
                              disabled={!payoutAmount.trim()}
                              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-popover)] px-3 py-2 text-[12.5px] text-ink-100 transition-colors hover:text-ink-50 disabled:opacity-40"
                            >
                              <Plus size={13} /> {t('aem.addPayout')}
                            </button>
                          </div>
                        </div>
                      )}

                      {error && (
                        <div className="mt-5 rounded-lg border border-down/30 bg-down/10 px-3.5 py-2.5 text-[12px] text-down">
                          {error}
                        </div>
                      )}
                      <div className="mt-7 flex items-center justify-end gap-2 border-t border-[var(--color-border)] pt-5">
                        <button
                          type="button"
                          onClick={onClose}
                          className="rounded-lg border border-[var(--color-border)] bg-[var(--color-popover)] px-4 py-2 text-[12.5px] font-medium text-ink-100 transition-colors hover:text-ink-50"
                        >
                          {t('common.cancel')}
                        </button>
                        <button
                          type="submit"
                          disabled={saving || !name.trim()}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-ink-50 px-4 py-2 text-[12.5px] font-semibold text-ink-950 transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-60 [[data-theme=light]_&]:hover:bg-ink-50"
                        >
                          <Check size={13} /> {isCreate ? t('aem.create') : t('common.save')}
                        </button>
                      </div>
                    </motion.form>
                  )}
              </div>
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  )
}

const input =
  'min-h-11 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-popover)] px-3.5 py-2.5 text-[13.5px] text-ink-50 placeholder:text-ink-400 focus:border-[var(--color-ring)] focus:outline-none'

function Field({
  label,
  span,
  children,
}: {
  label: string
  span?: 2
  children: React.ReactNode
}) {
  return (
    <label className={span === 2 ? 'col-span-1 sm:col-span-2 flex flex-col gap-1.5' : 'flex flex-col gap-1.5'}>
      <span className="text-[12.5px] font-semibold text-ink-50">{label}</span>
      {children}
    </label>
  )
}
