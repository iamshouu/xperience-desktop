import { isReadonlyDemo } from '../lib/demoSession'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import SectionEyebrow from './SectionEyebrow'
import {
  ArrowDownRight,
  ArrowUpRight,
  Check,
  ImagePlus,
  Lightbulb,
  Plus,
  SlidersHorizontal,
  Star,
  X,
  type LucideIcon,
} from 'lucide-react'
import {
  addTrade,
  computeTrade,
  updateTrade,
  ENTRY_CHECKLIST,
  MINDSET_AFTER,
  MINDSET_BEFORE,
  MISTAKE_TAGS,
  optionLabel,
  QUALITY_GRADES,
  RISK_MINDSET,
  SESSION_LABELS,
  sessionForTime,
  SKIP_REASONS,
  usedSetups,
  type ChartKind,
  type Trade,
  type TradeResult,
  type TradeScreenshot,
  type TradeSession,
  type TradeSide,
  type TradeStatus,
} from '../lib/trades'
import { defaultPlanFor } from '../lib/tradingPlans'
import { useTradingPlans } from '../hooks/useTradingPlans'

const SESSIONS: TradeSession[] = ['asia', 'frankfurt', 'london', 'ny', 'off']
import { forgetTicker, getTickers, rememberTicker } from '../lib/tickers'
import {
  getCustomOptions,
  addCustomOption,
  removeCustomOption,
  type OptionCategory,
} from '../lib/customOptions'
import { uploadImage } from "../desktop/media"
import { localDateKey } from '../lib/date'
import { useTradePrefs } from '../hooks/useTradePrefs'
import { useFocusTrap } from '../hooks/useFocusTrap'
import type { OptionalTradeField } from '../lib/tradePrefs'
import { useT } from '../hooks/useT'
import { useAccounts } from '../hooks/useAccounts'
import { useActiveAccount } from '../hooks/useActiveAccount'
import { isAccountOpenForTrading } from '../lib/accounts'
import { useTrades } from '../hooks/useTrades'
import { formatMoney, type Currency } from '../lib/profile'
import { useProfile } from '../hooks/useProfile'
import DatePicker from './DatePicker'
import TimePicker from './TimePicker'
import TagInput from './TagInput'
import TickerPicker from './TickerPicker'
import PlanPicker from './PlanPicker'
import ChartsEditor from './ChartsEditor'
import AutoTextarea from './ui/AutoTextarea'

export interface BacktestBinding {
  setId: string
  assets: string[]
  capital: number
  defaultRiskPct: number
  create: (trade: Trade & { setId: string }) => void
  update: (id: string, patch: Partial<Trade>) => void
}

interface Props {
  open: boolean
  onClose: () => void
  editTrade?: Trade | null
  backtest?: BacktestBinding
}

type Outcome = 'win' | 'be' | 'lose' | 'open' | 'skip'

const today = () => localDateKey()
const newId = () =>
  crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`

const STARTER_SHOTS = 4
const MAX_SHOTS = 10
const AUTO_KIND: (ChartKind | null)[] = ['htf', 'ltf', 'entry', 'result']

const OPTIONAL_FIELDS: { id: OptionalTradeField; label: string }[] = [
  { id: 'entry',      label: 'Entry' },
  { id: 'exit',       label: 'Exit' },
  { id: 'stop',       label: 'Stop loss' },
  { id: 'takeProfit', label: 'Take profit' },
  { id: 'size',       label: 'Size' },
  { id: 'riskPct',    label: 'Risk %' },
  { id: 'rr',         label: 'R/R' },
  { id: 'result',     label: 'Result' },
  { id: 'setup',      label: 'Setup' },
  { id: 'notes',      label: 'Notes' },
]

function prettyPair(s: string) {
  const u = s.trim().toUpperCase()
  return /^[A-Z]{6}$/.test(u) ? `${u.slice(0, 3)}/${u.slice(3)}` : u
}

export default function AddTradeModal({ open: requestedOpen, onClose, editTrade, backtest }: Props) {
  const open = requestedOpen && !isReadonlyDemo()
  const { t, lang } = useT()
  const dialogRef = useRef<HTMLDivElement>(null)
  useFocusTrap(dialogRef, open)
  const isEditing = !!editTrade
  const btRef = useRef<BacktestBinding | undefined>(backtest)
  useEffect(() => {
    btRef.current = backtest
  }, [backtest])
  const [view, setView] = useState<'details' | 'before' | 'after'>('details')
  const [symbol, setSymbol] = useState('')
  const [side, setSide] = useState<TradeSide>('long')
  const [date, setDate] = useState(today)
  const [entryTime, setEntryTime] = useState('')
  const [exitTime, setExitTime] = useState('')
  const [exitDate, setExitDate] = useState('')
  const [entry, setEntry] = useState('')
  const [exitPrice, setExitPrice] = useState('')
  const [stop, setStop] = useState('')
  const [takeProfit, setTakeProfit] = useState('')
  const [size, setSize] = useState('')
  const [setup, setSetup] = useState('')
  const [notes, setNotes] = useState('')
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [htfPoi, setHtfPoi] = useState('')
  const [ltfEntry, setLtfEntry] = useState('')
  const [screenshots, setScreenshots] = useState<TradeScreenshot[]>([])
  const [rr, setRr] = useState('')
  const [riskPct, setRiskPct] = useState('')
  const [setupNote, setSetupNote] = useState('')
  const [checklist, setChecklist] = useState<string[]>([])
  const [mindsetBefore, setMindsetBefore] = useState<string[]>([])
  const [confidence, setConfidence] = useState<number | null>(null)
  const [quality, setQuality] = useState<string | null>(null)
  const [followedPlan, setFollowedPlan] = useState<'yes' | 'partly' | 'no' | null>(null)
  const [mindsetAfter, setMindsetAfter] = useState<string[]>([])
  const [executionRating, setExecutionRating] = useState<number | null>(null)
  const [mistakes, setMistakes] = useState<string[]>([])
  const [reviewNote, setReviewNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [shotError, setShotError] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [tickers, setTickers] = useState<string[]>(() => getTickers())
  const [prefs, setPrefs] = useTradePrefs()
  const [fieldsOpen, setFieldsOpen] = useState(false)
  const accounts = useAccounts()
  const tradableAccounts = useMemo(
    () => accounts.filter(isAccountOpenForTrading),
    [accounts],
  )
  const allTrades = useTrades()
  const setupOptions = useMemo(() => usedSetups(allTrades), [allTrades])
  const [activeAccountId] = useActiveAccount()
  const [profileForCurrency] = useProfile()
  const [accountId, setAccountId] = useState<string | null>(null)
  const [session, setSession] = useState<TradeSession | null>(null)
  const { plans } = useTradingPlans()
  const [planId, setPlanId] = useState<string | null>(null)
  const [skipReason, setSkipReason] = useState<string | null>(null)
  const planTouchedRef = useRef(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const liveIdRef = useRef<string | null>(null)
  const savingRef = useRef(false)

  const isOpenTrade = outcome === 'open'
  const isSkipTrade = outcome === 'skip'

  // Keep the plan defaulted to the one written for this asset and date until the
  // user picks one manually (new journal trades only).
  useEffect(() => {
    if (!open || isEditing || planTouchedRef.current || btRef.current) return
    setPlanId(defaultPlanFor(date, symbol, plans)?.id ?? null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, date, symbol, plans])

  useEffect(() => {
    if (!open) return
    // The modal fades in from opacity 0. Initialize the draft on the next task
    // so opening it does not synchronously cascade through dozens of renders.
    const timer = window.setTimeout(() => {
      setTickers(getTickers())
      setError(null)
      setShotError(null)
      setView('details')
      liveIdRef.current = editTrade?.id ?? null
      if (editTrade) {
        setSymbol(editTrade.symbol)
        setSide(editTrade.side)
        setDate(editTrade.date)
        setEntryTime(editTrade.entryTime ?? '')
        setExitTime(editTrade.exitTime ?? '')
        setExitDate(editTrade.exitDate && editTrade.exitDate !== editTrade.date ? editTrade.exitDate : '')
        setEntry(editTrade.entry != null ? String(editTrade.entry) : '')
        setExitPrice(editTrade.exit != null ? String(editTrade.exit) : '')
        setStop(editTrade.stop != null ? String(editTrade.stop) : '')
        setTakeProfit(editTrade.takeProfit != null ? String(editTrade.takeProfit) : '')
        setSize(editTrade.size != null ? String(editTrade.size) : '')
        setSetup(editTrade.setup)
        setNotes(editTrade.notes)
        setOutcome(
          editTrade.status === 'open'
            ? 'open'
            : editTrade.status === 'skipped'
              ? 'skip'
              : (editTrade.result ?? computeTrade(editTrade).effectiveResult ?? null),
        )
        setPlanId(editTrade.planId ?? null)
        setSkipReason(editTrade.skipReason ?? null)
        planTouchedRef.current = true
        setHtfPoi(editTrade.htfPoi ?? '')
        setLtfEntry(editTrade.ltfEntry ?? '')
        setScreenshots(editTrade.screenshots ?? [])
        setRr(editTrade.rr != null ? String(editTrade.rr) : '')
        setRiskPct(editTrade.riskPct != null ? String(editTrade.riskPct) : '')
        setAccountId(editTrade.accountId ?? null)
        setSession(editTrade.session ?? null)
        const p = editTrade.psych ?? {}
        setSetupNote(p.setupNote ?? '')
        setChecklist(p.checklist ?? [])
        setMindsetBefore(p.mindsetBefore ?? [])
        setConfidence(p.confidence ?? null)
        setQuality(p.quality ?? null)
        setFollowedPlan(p.followedPlan ?? null)
        setMindsetAfter(p.mindsetAfter ?? [])
        setExecutionRating(p.executionRating ?? null)
        setMistakes(p.mistakes ?? [])
        setReviewNote(p.reviewNote ?? '')
      } else {
        const bt0 = btRef.current
        setSymbol(bt0 && bt0.assets.length === 1 ? bt0.assets[0] : '')
        setSide('long')
        setDate(today())
        setEntryTime('')
        setExitTime('')
        setExitDate('')
        setEntry('')
        setExitPrice('')
        setStop('')
        setTakeProfit('')
        setSize('')
        setSetup('')
        setNotes('')
        setOutcome(null)
        setHtfPoi('')
        setLtfEntry('')
        setScreenshots([])
        setRr('')
        setRiskPct(bt0 && bt0.defaultRiskPct > 0 ? String(bt0.defaultRiskPct) : '')
        const activeAccount = activeAccountId && tradableAccounts.some((account) => account.id === activeAccountId)
          ? activeAccountId
          : null
        setAccountId(bt0 ? null : (activeAccount ?? tradableAccounts[0]?.id ?? null))
        setSession(null)
        setPlanId(null)
        setSkipReason(null)
        planTouchedRef.current = false
        setSetupNote('')
        setChecklist([])
        setMindsetBefore([])
        setConfidence(null)
        setQuality(null)
        setFollowedPlan(null)
        setMindsetAfter([])
        setExecutionRating(null)
        setMistakes([])
        setReviewNote('')
      }
    }, 0)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editTrade?.id])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const addImageFiles = useCallback(async (files: File[]) => {
    const images = files.filter((f) => f.type.startsWith('image/'))
    if (images.length === 0) return
    setShotError(null)
    setUploading(true)
    try {
      const base = screenshots.length
      const room = MAX_SHOTS - base
      const list = images.slice(0, Math.max(0, room))
      const assignedKinds = new Set(screenshots.map((shot) => shot.kind).filter(Boolean))
      const missingKinds = AUTO_KIND.filter((kind): kind is ChartKind => !!kind && !assignedKinds.has(kind))
      const added: TradeScreenshot[] = []
      for (let i = 0; i < list.length; i++) {
        try {
          const { url } = await uploadImage(list[i], editTrade?.id ?? 'new-trade')
          added.push({ id: newId(), url, caption: '', kind: missingKinds[i] ?? null, timeframe: null })
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err)
          setShotError(msg === 'image-too-large' ? t('atm.errImageLarge') : msg)
        }
      }
      if (added.length) setScreenshots((prev) => [...prev, ...added].slice(0, MAX_SHOTS))
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }, [editTrade?.id, screenshots, t])

  useEffect(() => {
    if (!open || view !== 'details') return
    const onPaste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.items ?? [])
        .filter((it) => it.kind === 'file' && it.type.startsWith('image/'))
        .map((it) => it.getAsFile())
        .filter((f): f is File => !!f)
      if (files.length) {
        e.preventDefault()
        void addImageFiles(files)
      }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [addImageFiles, open, view])

  const handlePickFiles = (files: FileList | null) => {
    if (files) void addImageFiles(Array.from(files))
  }

  const patchShot = useCallback((id: string, patch: Partial<TradeScreenshot>) =>
    setScreenshots((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s))), [])
  const removeShot = useCallback((id: string) =>
    setScreenshots((prev) => prev.filter((s) => s.id !== id)), [])

  const buildPayload = () => {
    const sym = symbol.trim().toUpperCase()
    const parseOpt = (v: string) => {
      if (!v.trim()) return null
      const n = parseFloat(v.replace(',', '.'))
      return Number.isFinite(n) ? n : null
    }
    const status: TradeStatus = isOpenTrade ? 'open' : isSkipTrade ? 'skipped' : 'closed'
    const resultVal: TradeResult | null =
      isOpenTrade || isSkipTrade ? null : ((outcome) ?? null)
    const entryV = parseOpt(entry)
    const stopV = parseOpt(stop)
    const exitV = isOpenTrade || isSkipTrade ? null : parseOpt(exitPrice)
    const eTime = entryTime.trim() || null
    const xTime = exitTime.trim() || null
    // Exit date: when closing a previously-open trade, stamp today + current time
    // (the user came back to close it) unless they set them; otherwise keep the
    // provided exit date or the same day as entry.
    const wasOpen = editTrade?.status === 'open'
    let exitDateV: string | null
    let xTimeFinal = xTime
    if (isOpenTrade || isSkipTrade) {
      exitDateV = null
    } else if (wasOpen && !exitDate.trim()) {
      exitDateV = today()
      if (!xTimeFinal) {
        const d = new Date()
        const p = (n: number) => String(n).padStart(2, '0')
        xTimeFinal = `${p(d.getHours())}:${p(d.getMinutes())}`
      }
    } else {
      exitDateV = exitDate.trim() || date
    }
    const geomChanged = !!editTrade && (
      entryV !== (editTrade.entry ?? null) ||
      stopV !== (editTrade.stop ?? null) ||
      exitV !== (editTrade.exit ?? null) ||
      side !== editTrade.side ||
      eTime !== (editTrade.entryTime ?? null) ||
      xTime !== (editTrade.exitTime ?? null)
    )
    const payloadAccountId = !editTrade && accountId != null && !tradableAccounts.some(
      (account) => account.id === accountId,
    )
      ? tradableAccounts[0]?.id ?? null
      : accountId
    return {
      symbol: sym,
      side,
      status,
      date,
      entryTime: eTime,
      exitTime: xTimeFinal,
      exitDate: exitDateV,
      accountId: payloadAccountId,
      entry:      entryV,
      exit:       exitV,
      stop:       stopV,
      takeProfit: parseOpt(takeProfit),
      size:       parseOpt(size),
      rr:         parseOpt(rr),
      riskPct:    parseOpt(riskPct),
      result:     resultVal,
      session:    session ?? sessionForTime(entryTime) ?? (editTrade?.session ?? null),
      htfPoi:     htfPoi.trim() || null,
      ltfEntry:   ltfEntry.trim() || null,
      screenshots,
      psych: {
        setupNote: setupNote.trim(),
        checklist,
        mindsetBefore,
        confidence,
        quality,
        followedPlan,
        mindsetAfter,
        executionRating,
        mistakes,
        reviewNote: reviewNote.trim(),
      },
      setup:      setup.trim(),
      notes:      notes.trim(),
      planId,
      skipReason: isSkipTrade ? skipReason : null,
      ...(geomChanged ? { mae: null, mfe: null } : {}),
    }
  }

  const handleSubmit = (e: FormEvent) => e.preventDefault()

  useEffect(() => {
    if (!open || !symbol.trim()) return
    const id = setTimeout(() => {
      const payload = buildPayload()
      const bt = btRef.current
      if (liveIdRef.current) {
        if (bt) bt.update(liveIdRef.current, payload)
        else void updateTrade(liveIdRef.current, payload)
      } else if (!savingRef.current) {
        savingRef.current = true
        if (bt) {
          const rowId = newId()
          bt.create({ ...payload, id: rowId, createdAt: Date.now(), setId: bt.setId })
          liveIdRef.current = rowId
          savingRef.current = false
        } else {
          void addTrade(payload)
            .then((tr) => {
              liveIdRef.current = tr.id
              rememberTicker(payload.symbol)
              void updateTrade(tr.id, buildPayload())
            })
            .catch(() => { /* createTrade reports the write failure. */ })
            .finally(() => { savingRef.current = false })
        }
      }
    }, 500)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    open, symbol, side, date, session, entryTime, exitTime, exitDate, accountId, entry, exitPrice, tradableAccounts,
    stop, takeProfit, size, rr, riskPct, outcome, planId, skipReason, htfPoi, ltfEntry, screenshots,
    setup, notes, setupNote, checklist, mindsetBefore, confidence, quality,
    followedPlan, mindsetAfter, executionRating, mistakes, reviewNote,
  ])

  const handleRemoveTicker = (sym: string) => {
    forgetTicker(sym)
    setTickers(getTickers())
  }

  const displayCurrency: Currency = backtest ? 'USD' : profileForCurrency.currency

  const previewCapital = backtest
    ? backtest.capital
    : ((accountId ? accounts.find((a) => a.id === accountId)?.capital : null) ??
      profileForCurrency.capital)
  const riskNum = parseFloat(riskPct.replace(',', '.'))
  const rrNum = parseFloat(rr.replace(',', '.'))
  const riskMoney =
    Number.isFinite(riskNum) && riskNum > 0 && Number.isFinite(previewCapital)
      ? previewCapital * (riskNum / 100)
      : null
  const rewardMoney =
    riskMoney != null && Number.isFinite(rrNum) ? riskMoney * Math.abs(rrNum) : null

  const resultPnl =
    outcome === 'win' ? rewardMoney
    : outcome === 'lose' ? (riskMoney != null ? -riskMoney : null)
    : outcome === 'be' ? 0
    : null
  const resultPct =
    resultPnl != null && Number.isFinite(previewCapital) && previewCapital > 0
      ? (resultPnl / previewCapital) * 100
      : null

  const derivedSession = sessionForTime(entryTime)

  const priceWarning = (() => {
    const e = parseFloat(entry.replace(',', '.'))
    const s = parseFloat(stop.replace(',', '.'))
    const tp = parseFloat(takeProfit.replace(',', '.'))
    if (!Number.isFinite(e)) return null
    const long = side === 'long'
    if (Number.isFinite(s) && (long ? s >= e : s <= e))
      return long ? t('atm.warnStopLong') : t('atm.warnStopShort')
    if (Number.isFinite(tp) && (long ? tp <= e : tp >= e))
      return long ? t('atm.warnTpLong') : t('atm.warnTpShort')
    return null
  })()

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 z-[55] bg-black/70 backdrop-blur-sm"
          />
          <div className="pointer-events-none fixed inset-0 z-[60] overflow-y-auto">
            <div className="flex min-h-full items-center justify-center px-4 py-10">
              <motion.div
                key="modal"
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="trade-modal-title"
                tabIndex={-1}
                initial={{ opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 12 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="pointer-events-auto relative w-full max-w-[820px] overflow-hidden rounded-2xl border border-[rgb(var(--overlay)/0.10)] bg-ink-800 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.8)]"
              >
                <button
                  type="button"
                  onClick={onClose}
                  className="absolute right-4 top-4 z-10 rounded-lg bg-ink-800/70 p-1.5 text-ink-100 backdrop-blur transition-colors hover:bg-[rgb(var(--overlay)/0.10)] hover:text-ink-50"
                  aria-label={t('common.close')}
                >
                  <X size={18} />
                </button>

                <form onSubmit={handleSubmit} className="flex max-h-[90dvh] flex-col">
                  <div className="min-h-0 flex-1 overflow-y-auto">
                    <div className="px-4 pb-3 pt-6 sm:px-8">
                      <span className="text-[10.5px] font-medium uppercase tracking-[0.22em] text-ink-100">
                        {isEditing ? t('atm.titleEdit') : t('atm.titleNew')}
                      </span>

                      <h2 id="trade-modal-title" className="mt-2 text-[28px] font-semibold leading-none tracking-tight text-ink-50">
                        {symbol.trim() ? prettyPair(symbol) : <span className="text-ink-100">{t('atm.titleNew')}</span>}
                      </h2>

                      <div className="mt-4 flex items-center justify-between gap-3">
                        {!backtest && (
                        <div className="xp-segmented flex w-fit items-center gap-1 rounded-lg bg-[rgb(var(--overlay)/0.04)] p-0.5">
                      {([
                        { id: 'details', label: t('atm.tabDetails') },
                        { id: 'before', label: t('atm.tabBefore') },
                        { id: 'after', label: t('atm.tabAfter') },
                      ] as const).map((tab) => {
                        const active = view === tab.id
                        return (
                          <button aria-pressed={active}
                            key={tab.id}
                            type="button"
                            onClick={() => setView(tab.id)}
                            className={[
                              'relative rounded-md px-3.5 py-1.5 text-[11.5px] transition-colors',
                              active ? 'text-ink-50' : 'text-ink-100 hover:text-ink-100',
                            ].join(' ')}
                          >
                            {active && (
                              <motion.span
                                layoutId="trade-modal-tab" data-segment-indicator
                                className="absolute inset-0 rounded-md bg-[rgb(var(--overlay)/0.10)]"
                                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                              />
                            )}
                            <span className="relative z-10 inline-flex items-center gap-1.5">
                              {tab.label}
                            </span>
                          </button>
                        )
                      })}
                        </div>
                        )}

                        <div className="relative shrink-0">
                          <button
                            type="button"
                            onClick={() => setFieldsOpen((o) => !o)}
                            title={t('atm.fields')}
                            aria-label={t('atm.fields')}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.06)] hover:text-ink-50"
                          >
                            <SlidersHorizontal size={15} />
                          </button>
                          {fieldsOpen && (
                            <>
                              <div className="fixed inset-0 z-30" onClick={() => setFieldsOpen(false)} />
                              <div className="absolute right-0 top-[calc(100%+6px)] z-40 w-[264px] max-w-[calc(100vw-2rem)] rounded-xl border border-[rgb(var(--overlay)/0.10)] bg-ink-800 p-2 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.8)]">
                                <div className="mb-1 px-1.5 pt-1 text-[10px] uppercase tracking-[0.16em] text-ink-100">{t('atm.fieldsTitle')}</div>
                                {OPTIONAL_FIELDS.map((f) => {
                                  const on = prefs[f.id]
                                  return (
                                    <button
                                      key={f.id}
                                      type="button"
                                      onClick={() => setPrefs({ [f.id]: !on })}
                                      className="flex w-full items-center justify-between gap-3 rounded-lg px-1.5 py-1.5 text-left transition-colors hover:bg-[rgb(var(--overlay)/0.05)]"
                                    >
                                      <span className="text-[12.5px] text-ink-100">{f.label}</span>
                                      <FieldToggle on={on} />
                                    </button>
                                  )
                                })}
                              </div>
                            </>
                          )}
                        </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 divide-x divide-[rgb(var(--overlay)/0.06)] border-b border-[rgb(var(--overlay)/0.06)] px-4 py-3 sm:px-8">
                    <SummaryStat
                      label={t('atm.outcome')}
                      value={outcome ? OUTCOME_META[outcome].label : '—'}
                      color={
                        outcome === 'win' ? 'var(--color-up)'
                        : outcome === 'lose' ? 'var(--color-down)'
                        : outcome === 'open' ? 'var(--color-accent)'
                        : 'var(--color-ink-100)'
                      }
                    />
                    <SummaryStat
                      label={t('atm.profitPct')}
                      value={resultPct != null ? `${resultPct > 0 ? '+' : resultPct < 0 ? '−' : ''}${Math.abs(resultPct).toFixed(2)}%` : '—'}
                      color={resultPct != null ? (resultPct > 0 ? 'var(--color-up)' : resultPct < 0 ? 'var(--color-down)' : 'var(--color-ink-200)') : 'var(--color-ink-300)'}
                    />
                    <SummaryStat
                      label={t('atm.netResult')}
                      value={resultPnl != null ? `${resultPnl > 0 ? '+' : resultPnl < 0 ? '−' : ''}${formatMoney(Math.abs(resultPnl), displayCurrency)}` : '—'}
                      color={resultPnl != null ? (resultPnl > 0 ? 'var(--color-up)' : resultPnl < 0 ? 'var(--color-down)' : 'var(--color-ink-200)') : 'var(--color-ink-300)'}
                    />
                  </div>

                  {view === 'details' && (
                    <div className="space-y-6 px-4 py-6 sm:px-8">
                      <div className="rounded-xl border border-[rgb(var(--overlay)/0.06)] bg-[rgb(var(--overlay)/0.015)] px-4">
                        <PropRow label={t('atm.pair')} required>
                          <div className="max-w-[300px]">
                            <TickerPicker
                              value={symbol}
                              onChange={setSymbol}
                              tickers={backtest ? backtest.assets : tickers}
                              onRemove={handleRemoveTicker}
                              locked={!!backtest}
                            />
                          </div>
                        </PropRow>

                        <PropRow label={t('atm.side')}>
                          <div className="xp-rounded-group inline-flex h-10 items-center gap-1 rounded-lg border border-[rgb(var(--overlay)/0.08)] bg-[rgb(var(--overlay)/0.02)] p-1">
                            {([
                              { value: 'long', label: t('atm.long'), Icon: ArrowUpRight, tone: 'up' },
                              { value: 'short', label: t('atm.short'), Icon: ArrowDownRight, tone: 'down' },
                            ] as const).map((o) => {
                              const active = side === o.value
                              const activeCls = o.tone === 'up' ? 'bg-up/15 text-up' : 'bg-down/15 text-down'
                              return (
                                <button aria-pressed={active}
                                  key={o.value}
                                  type="button"
                                  onClick={() => setSide(o.value)}
                                  className={['inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-[12.5px] font-medium transition-colors', active ? activeCls : 'text-ink-100 hover:text-ink-100'].join(' ')}
                                >
                                  <o.Icon size={14} strokeWidth={2} />
                                  {o.label}
                                </button>
                              )
                            })}
                          </div>
                        </PropRow>

                        <PropRow label={t('atm.date')}>
                          <div className="w-[180px]"><DatePicker value={date} onChange={setDate} max={today()} /></div>
                        </PropRow>
                        <PropRow label={t('atm.entryTime')}>
                          <div className="w-[120px]"><TimePicker value={entryTime} onChange={setEntryTime} /></div>
                        </PropRow>
                        <PropRow label={t('atm.endTime')}>
                          <div className="w-[120px]"><TimePicker value={exitTime} onChange={setExitTime} /></div>
                        </PropRow>
                        {!isOpenTrade && !isSkipTrade && (
                          <PropRow label={t('atm.exitDate')}>
                            <div className="w-[180px]"><DatePicker value={exitDate || date} onChange={setExitDate} max={today()} /></div>
                          </PropRow>
                        )}

                        <PropRow label={t('atm.session')}>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {SESSIONS.map((s) => {
                              const active = (session ?? derivedSession) === s
                              const isAuto = session == null && derivedSession === s
                              return (
                                <button
                                  key={s}
                                  type="button"
                                  onClick={() => setSession(session === s ? null : s)}
                                  className={['inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11.5px] font-medium transition-colors', active ? 'border-[rgb(var(--overlay)/0.20)] bg-[rgb(var(--overlay)/0.08)] text-ink-50' : 'border-[rgb(var(--overlay)/0.06)] bg-[rgb(var(--overlay)/0.02)] text-ink-100 hover:bg-[rgb(var(--overlay)/0.04)] hover:text-ink-100'].join(' ')}
                                >
                                  {SESSION_LABELS[s]}
                                  {isAuto && <span className="text-ink-100"> · {t('atm.auto')}</span>}
                                </button>
                              )
                            })}
                          </div>
                        </PropRow>

                        {prefs.entry && (
                          <PropRow label={t('atm.entry')}>
                            <div className="w-44"><input type="number" step="any" value={entry} onChange={(e) => setEntry(e.target.value)} className={input} /></div>
                          </PropRow>
                        )}
                        {prefs.stop && (
                          <PropRow label={t('atm.stopLoss')}>
                            <div className="w-44"><input type="number" step="any" value={stop} onChange={(e) => setStop(e.target.value)} className={input} placeholder={t('atm.opt')} /></div>
                          </PropRow>
                        )}
                        {prefs.takeProfit && (
                          <PropRow label={t('atm.takeProfit')}>
                            <div className="w-44"><input type="number" step="any" value={takeProfit} onChange={(e) => setTakeProfit(e.target.value)} className={input} placeholder={t('atm.opt')} /></div>
                          </PropRow>
                        )}
                        {prefs.exit && (
                          <PropRow label={t('atm.exit')}>
                            <div className="w-44">
                              <input type="number" step="any" value={exitPrice} onChange={(e) => setExitPrice(e.target.value)} disabled={isOpenTrade || isSkipTrade} className={[input, isOpenTrade || isSkipTrade ? 'cursor-not-allowed opacity-40' : ''].join(' ')} placeholder={isOpenTrade || isSkipTrade ? '—' : ''} />
                            </div>
                          </PropRow>
                        )}
                        {prefs.size && (
                          <PropRow label={t('atm.size')}>
                            <div className="w-44"><input type="number" step="any" value={size} onChange={(e) => setSize(e.target.value)} className={input} placeholder={t('atm.opt')} /></div>
                          </PropRow>
                        )}
                        {prefs.riskPct && (
                          <PropRow label={t('atm.risk')}>
                            <div className="relative w-44">
                              <input type="number" step="any" value={riskPct} onChange={(e) => setRiskPct(e.target.value)} className={[input, 'pr-7'].join(' ')} />
                              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-ink-100">%</span>
                            </div>
                          </PropRow>
                        )}
                        {prefs.rr && (
                          <PropRow label="R/R">
                            <div className="relative w-44">
                              <input type="number" step="any" value={rr} onChange={(e) => setRr(e.target.value)} className={[input, 'pr-7'].join(' ')} />
                              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-ink-100">R</span>
                            </div>
                          </PropRow>
                        )}
                        {prefs.result && (
                          <PropRow label={t('atm.outcome')}>
                            <div className="max-w-[540px]">
                              <TileGroup
                                value={outcome}
                                onChange={(v) => setOutcome(v === outcome ? null : v)}
                                cols={5}
                                options={[
                                  { value: 'win',  label: t('atm.win'),  tone: 'up'   },
                                  { value: 'be',   label: 'B/E' },
                                  { value: 'lose', label: t('atm.lose'), tone: 'down' },
                                  { value: 'open', label: t('atm.open') },
                                  { value: 'skip', label: t('atm.skip') },
                                ]}
                              />
                            </div>
                          </PropRow>
                        )}
                        {isSkipTrade && (
                          <PropRow label={t('atm.skipReason')}>
                            <div className="max-w-[300px]">
                              <select
                                value={skipReason ?? ''}
                                onChange={(e) => setSkipReason(e.target.value || null)}
                                className={[input, 'trade-skip-reason-select appearance-none pr-8 font-sans'].join(' ')}
                              >
                                <option value="">—</option>
                                {SKIP_REASONS.map((r) => (
                                  <option key={r} value={r}>
                                    {optionLabel(r, lang)}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </PropRow>
                        )}
                        {!backtest && plans.length > 0 && (
                          <PropRow label={t('atm.plan')}>
                            <div className="max-w-[300px]">
                              <PlanPicker
                                value={planId}
                                onChange={(id) => {
                                  planTouchedRef.current = true
                                  setPlanId(id)
                                }}
                                plans={plans}
                                symbol={symbol}
                                date={date}
                              />
                            </div>
                          </PropRow>
                        )}
                        {prefs.setup && (
                          <PropRow label={t('td.setupTag')}>
                            <div className="max-w-[300px]">
                              <TagInput historyKey="setup" value={setup} onChange={setSetup} extra={setupOptions} placeholder={t('atm.patternPlaceholder')} />
                            </div>
                          </PropRow>
                        )}
                      </div>

                      {priceWarning && (
                        <div className="text-[11.5px] text-down">⚠ {priceWarning}</div>
                      )}

                      {riskMoney != null && (
                        <div className="flex items-center gap-3 rounded-lg border border-[rgb(var(--overlay)/0.06)] bg-[rgb(var(--overlay)/0.02)] px-3 py-2 text-[12px]">
                          <span className="text-[10px] uppercase tracking-[0.16em] text-ink-100">{t('atm.preview')}</span>
                          <span className="text-ink-100">{t('atm.risk')}</span>
                          <span className="font-mono text-down">−{formatMoney(riskMoney, displayCurrency)}</span>
                          {rewardMoney != null && (
                            <>
                              <span className="text-ink-100">{t('atm.target')}</span>
                              <span className="font-mono text-up">+{formatMoney(rewardMoney, displayCurrency)}</span>
                            </>
                          )}
                          {Number.isFinite(rrNum) && rrNum > 0 && (
                            <span className="ml-auto font-mono text-ink-100">{rrNum.toFixed(2)}R</span>
                          )}
                        </div>
                      )}

                      {error && (
                        <div className="rounded-lg border border-down/30 bg-down/10 px-3 py-1.5 text-[11.5px] text-down">
                          {error}
                        </div>
                      )}

                      <div className="border-t border-[rgb(var(--overlay)/0.08)] pt-5">
                        <div className="mb-1 text-[10.5px] font-medium uppercase tracking-[0.22em] text-ink-100">
                          {t('atm.tabCharts')}
                        </div>
                        <ChartsEditor
                          screenshots={screenshots}
                          uploading={uploading}
                          error={shotError}
                          onPick={() => fileRef.current?.click()}
                          onDropFiles={(files) => void addImageFiles(files)}
                          onPatch={patchShot}
                          onRemove={removeShot}
                          maxShots={MAX_SHOTS}
                          starterShots={STARTER_SHOTS}
                        />
                      </div>
                    </div>
                  )}

                  {view === 'before' && (
                    <BeforeView
                      setupNote={setupNote}
                      onSetupNote={setSetupNote}
                      setup={setup}
                      onSetup={setSetup}
                      setupOptions={setupOptions}
                      htfPoi={htfPoi}
                      onHtfPoi={setHtfPoi}
                      ltfEntry={ltfEntry}
                      onLtfEntry={setLtfEntry}
                      checklist={checklist}
                      onChecklist={setChecklist}
                      mindset={mindsetBefore}
                      onMindset={setMindsetBefore}
                      confidence={confidence}
                      onConfidence={setConfidence}
                      quality={quality}
                      onQuality={setQuality}
                    />
                  )}

                  {view === 'after' && (
                    <AfterView
                      outcome={outcome}
                      rr={Number.isFinite(rrNum) ? rrNum : null}
                      riskMoney={riskMoney}
                      rewardMoney={rewardMoney}
                      currency={displayCurrency}
                      rulesMet={checklist.length}
                      rulesTotal={uniq([...ENTRY_CHECKLIST, ...getCustomOptions('checklist'), ...checklist]).length}
                      onGoToDetails={() => setView('details')}
                      onGoToCharts={() => setView('details')}
                      hasResultShot={screenshots.some((s) => s.kind === 'result')}
                      followedPlan={followedPlan}
                      onFollowedPlan={setFollowedPlan}
                      mindset={mindsetAfter}
                      onMindset={setMindsetAfter}
                      rating={executionRating}
                      onRating={setExecutionRating}
                      mistakes={mistakes}
                      onMistakes={setMistakes}
                      note={reviewNote}
                      onNote={setReviewNote}
                    />
                  )}

                  </div>

                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    multiple
                    hidden
                    onChange={(e) => handlePickFiles(e.target.files)}
                  />

                </form>
              </motion.div>
            </div>
          </div>
        </>
      )}
    </AnimatePresence>
  )
}

const input =
  'h-10 w-full rounded-lg border border-[rgb(var(--overlay)/0.08)] bg-[rgb(var(--overlay)/0.02)] px-3 font-mono text-[13px] text-ink-50 placeholder:text-ink-400 focus:border-accent-dim focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none'

function PropRow({
  label,
  required,
  children,
}: {
  label: string
  required?: boolean
  children: React.ReactNode
}) {
  return (
    <div className="flex min-h-[48px] flex-col gap-1.5 border-b border-[rgb(var(--overlay)/0.05)] py-2.5 last:border-0 sm:flex-row sm:items-center sm:gap-3 sm:py-2">
      <div className="text-[12.5px] text-ink-100 sm:w-[150px] sm:shrink-0">
        {label}
        {required && <span className="text-accent"> *</span>}
      </div>
      <div className="min-w-0 sm:flex-1">{children}</div>
    </div>
  )
}

function FieldToggle({ on }: { on: boolean }) {
  return (
    <span
      className={[
        'relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full transition-colors',
        on ? 'bg-accent' : 'bg-[rgb(var(--overlay)/0.15)]',
      ].join(' ')}
    >
      <span
        className={[
          'inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform',
          on ? 'translate-x-[15px]' : 'translate-x-[2px]',
        ].join(' ')}
      />
    </span>
  )
}

function SummaryStat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="flex flex-col gap-1 px-4 first:pl-0">
      <span className="text-[9.5px] font-medium uppercase tracking-[0.18em] text-ink-100">{label}</span>
      <span className="text-[16px] font-semibold leading-none tabular-nums text-ink-50" style={color ? { color } : undefined}>
        {value}
      </span>
    </div>
  )
}


function PsychField({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2" role="group" aria-label={label}>
      <div>
        <div className="text-[12px] font-semibold uppercase tracking-[0.14em] text-ink-50">{label}</div>
        {hint && <div className="mt-1 text-[12px] leading-snug text-ink-100">{hint}</div>}
      </div>
      {children}
    </div>
  )
}


const uniq = (arr: string[]) => Array.from(new Set(arr))

function commitCustom(
  label: string,
  presets: readonly string[],
  category: OptionCategory,
  setCustoms: (v: string[]) => void,
  value: string[],
  onChange: (v: string[]) => void,
) {
  const v = label.trim()
  if (!v) return
  const preset = presets.find((p) => p.toLowerCase() === v.toLowerCase())
  let canonical = preset
  if (!canonical) {
    const updated = addCustomOption(category, v)
    setCustoms(updated)
    canonical = updated.find((o) => o.toLowerCase() === v.toLowerCase()) ?? v
  }
  if (!value.includes(canonical)) onChange([...value, canonical])
}

function removeCustom(
  label: string,
  category: OptionCategory,
  setCustoms: (v: string[]) => void,
  value: string[],
  onChange: (v: string[]) => void,
) {
  setCustoms(removeCustomOption(category, label))
  if (value.includes(label)) onChange(value.filter((x) => x !== label))
}

function AddOption({ onAdd, block = false }: { onAdd: (v: string) => void; block?: boolean }) {
  const { t } = useT()
  const [editing, setEditing] = useState(false)
  const [val, setVal] = useState('')
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (editing) ref.current?.focus()
  }, [editing])

  const commit = () => {
    const v = val.trim()
    if (v) onAdd(v)
    setVal('')
    setEditing(false)
  }
  const cancel = () => {
    setVal('')
    setEditing(false)
  }

  if (editing) {
    return (
      <input
        ref={ref}
        value={val}
        onChange={(e) => setVal(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            commit()
          } else if (e.key === 'Escape') {
            e.preventDefault()
            cancel()
          }
        }}
        onBlur={commit}
        placeholder={t('atm.addCustomPlaceholder')}
        className={[
          block ? 'h-[38px] w-full rounded-lg px-3 text-[12.5px]' : 'h-[32px] w-[170px] rounded-md px-3 text-[12px]',
          'border border-accent-dim bg-[rgb(var(--overlay)/0.04)] text-ink-50 placeholder:text-ink-400 focus:outline-none',
        ].join(' ')}
      />
    )
  }
  return (
    <button
      type="button"
      onClick={() => setEditing(true)}
      className={[
        block
          ? 'flex h-[38px] w-full items-center justify-center gap-1.5 rounded-lg px-3 text-[12.5px]'
          : 'inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-[12px] font-medium',
        'border border-dashed border-[rgb(var(--overlay)/0.15)] text-ink-100 transition-colors hover:border-accent-dim/60 hover:text-ink-100',
      ].join(' ')}
    >
      <Plus size={13} strokeWidth={2.25} /> {block ? t('atm.addRule') : t('common.add')}
    </button>
  )
}

function MoodChips({
  presets,
  category,
  value,
  onChange,
}: {
  presets: readonly string[]
  category: OptionCategory
  value: string[]
  onChange: (v: string[]) => void
}) {
  const { t, lang } = useT()
  const [customs, setCustoms] = useState<string[]>(() => getCustomOptions(category))
  const options = uniq([...presets, ...customs, ...value])
  const toggle = (o: string) =>
    onChange(value.includes(o) ? value.filter((x) => x !== o) : [...value, o])
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => {
        const active = value.includes(o)
        const risk = RISK_MINDSET.has(o)
        const isCustom = !presets.includes(o)
        const activeCls = risk ? 'border-down/45 bg-down/12 text-down' : 'border-up/45 bg-up/12 text-up'
        return (
          <span key={o} className="group relative inline-flex">
            <button
              type="button"
              aria-pressed={active}
              onClick={() => toggle(o)}
              className={[
                'rounded-md border py-1.5 text-[12px] font-medium transition-colors',
                isCustom ? 'pl-3 pr-7' : 'px-3',
                active ? activeCls : 'border-[rgb(var(--overlay)/0.08)] bg-[rgb(var(--overlay)/0.02)] text-ink-100 hover:bg-[rgb(var(--overlay)/0.05)] hover:text-ink-100',
              ].join(' ')}
            >
              {optionLabel(o, lang)}
            </button>
            {isCustom && (
              <button
                type="button"
                aria-label={t('atm.removeOption')}
                onClick={() => removeCustom(o, category, setCustoms, value, onChange)}
                className="absolute right-1 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full text-ink-100 transition-colors hover:bg-down/15 hover:text-down"
              >
                <X size={11} strokeWidth={2.5} />
              </button>
            )}
          </span>
        )
      })}
      <AddOption onAdd={(label) => commitCustom(label, presets, category, setCustoms, value, onChange)} />
    </div>
  )
}

function Rating({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  const { t } = useT()
  return (
    <div className="flex items-center gap-1.5" role="group" aria-label={t('atm.ratingAria')}>
      {[1, 2, 3, 4, 5].map((n) => {
        const active = value != null && n <= value
        return (
          <button
            key={n}
            type="button"
            onClick={() => onChange(value === n ? null : n)}
            aria-label={t('atm.starsAria', { n })}
            className="rounded-md p-0.5 transition-transform hover:scale-110 active:scale-95"
          >
            <Star
              size={26}
              strokeWidth={1.75}
              className={active ? 'fill-accent text-accent' : 'text-ink-100'}
            />
          </button>
        )
      })}
      {value != null && <span className="ml-1.5 font-mono text-[12px] text-ink-100">{value}/5</span>}
    </div>
  )
}

const psychArea =
  'w-full min-h-[4.5rem] rounded-lg border border-[rgb(var(--overlay)/0.08)] bg-[rgb(var(--overlay)/0.02)] px-3.5 py-3 text-[13px] leading-relaxed text-ink-100 placeholder:text-ink-400 focus:border-accent-dim focus:outline-none'

function SectionTitle({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <div className="mb-4 flex items-baseline gap-2">
      <SectionEyebrow>{children}</SectionEyebrow>
      {hint && <span className="text-[11px] text-ink-100">{hint}</span>}
    </div>
  )
}

function Checklist({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const { t, lang } = useT()
  const [customs, setCustoms] = useState<string[]>(() => getCustomOptions('checklist'))
  const options = uniq([...ENTRY_CHECKLIST, ...customs, ...value])
  const toggle = (r: string) =>
    onChange(value.includes(r) ? value.filter((x) => x !== r) : [...value, r])
  const met = value.filter((r) => options.includes(r)).length
  const all = options.length > 0 && met === options.length
  return (
    <div>
      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        {options.map((r) => {
          const on = value.includes(r)
          const isCustom = !(ENTRY_CHECKLIST as readonly string[]).includes(r)
          return (
            <div key={r} className="group relative">
              <button
                type="button"
                onClick={() => toggle(r)}
                className={[
                  'flex w-full items-center gap-2.5 rounded-lg border py-2 text-left text-[12.5px] transition-colors',
                  isCustom ? 'pl-3 pr-8' : 'px-3',
                  on
                    ? 'border-up/35 bg-up/10 text-ink-50'
                    : 'border-[rgb(var(--overlay)/0.07)] bg-[rgb(var(--overlay)/0.02)] text-ink-100 hover:bg-[rgb(var(--overlay)/0.05)]',
                ].join(' ')}
              >
                <span
                  className={[
                    'flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border transition-colors',
                    on ? 'border-up bg-up text-ink-950' : 'border-white/20',
                  ].join(' ')}
                >
                  {on && <Check size={11} strokeWidth={3} />}
                </span>
                {optionLabel(r, lang)}
              </button>
              {isCustom && (
                <button
                  type="button"
                  aria-label={t('atm.removeOption')}
                  onClick={() => removeCustom(r, 'checklist', setCustoms, value, onChange)}
                  className="absolute right-1.5 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded text-ink-100 opacity-0 transition-all hover:bg-down/15 hover:text-down group-hover:opacity-100"
                >
                  <X size={11} strokeWidth={2.5} />
                </button>
              )}
            </div>
          )
        })}
        <AddOption
          block
          onAdd={(label) => commitCustom(label, ENTRY_CHECKLIST, 'checklist', setCustoms, value, onChange)}
        />
      </div>
      <div className="mt-2 text-[11.5px]">
        <span className={all ? 'text-up' : met > 0 ? 'text-ink-100' : 'text-ink-100'}>
          {t('atm.rulesMet', { met, total: options.length })}
        </span>
        {!all && met > 0 && <span className="text-ink-100"> · {t('atm.offPlan')}</span>}
      </div>
    </div>
  )
}

function GradeSelect({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  return (
    <div className="flex gap-2">
      {QUALITY_GRADES.map((g) => {
        const active = value === g.id
        return (
          <button
            key={g.id}
            type="button"
            onClick={() => onChange(active ? null : g.id)}
            className={[
              'flex h-10 min-w-[44px] items-center justify-center rounded-lg border text-[15px] font-semibold transition-colors',
              active ? 'text-ink-950' : 'border-[rgb(var(--overlay)/0.08)] bg-[rgb(var(--overlay)/0.02)] text-ink-100 hover:bg-[rgb(var(--overlay)/0.05)]',
            ].join(' ')}
            style={active ? { background: g.color, borderColor: g.color } : undefined}
          >
            {g.id}
          </button>
        )
      })}
    </div>
  )
}

function BeforeView({
  setupNote,
  onSetupNote,
  setup,
  onSetup,
  setupOptions,
  htfPoi,
  onHtfPoi,
  ltfEntry,
  onLtfEntry,
  checklist,
  onChecklist,
  mindset,
  onMindset,
  confidence,
  onConfidence,
  quality,
  onQuality,
}: {
  setupNote: string
  onSetupNote: (v: string) => void
  setup: string
  onSetup: (v: string) => void
  setupOptions: string[]
  htfPoi: string
  onHtfPoi: (v: string) => void
  ltfEntry: string
  onLtfEntry: (v: string) => void
  checklist: string[]
  onChecklist: (v: string[]) => void
  mindset: string[]
  onMindset: (v: string[]) => void
  confidence: number | null
  onConfidence: (v: number | null) => void
  quality: string | null
  onQuality: (v: string | null) => void
}) {
  const { t } = useT()
  const riskFlagged = mindset.some((m) => RISK_MINDSET.has(m))
  return (
    <div className="px-5 py-5">
      <section className="space-y-5">
        <SectionTitle>{t('atm.thesis')}</SectionTitle>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <PsychField label={t('atm.patternTag')} hint={t('atm.patternTagHint')}>
            <TagInput historyKey="setup" value={setup} onChange={onSetup} extra={setupOptions} placeholder={t('atm.patternPlaceholder')} />
          </PsychField>
          <PsychField label="HTF POI" hint={t('atm.htfPoiHint')}>
            <TagInput historyKey="htfPoi" value={htfPoi} onChange={onHtfPoi} placeholder={t('atm.htfPoiPlaceholder')} />
          </PsychField>
          <PsychField label="LTF Entry" hint={t('atm.ltfEntryHint')}>
            <TagInput historyKey="ltfEntry" value={ltfEntry} onChange={onLtfEntry} placeholder={t('atm.ltfEntryPlaceholder')} />
          </PsychField>
        </div>
        <PsychField label={t('atm.setupNotes')} hint={t('atm.setupNotesHint')}>
          <AutoTextarea
            value={setupNote}
            onChange={(e) => onSetupNote(e.target.value)}
            placeholder={t('atm.setupNotesPlaceholder')}
            className={psychArea}
          />
        </PsychField>
      </section>

      <div className="my-6 h-px bg-[rgb(var(--overlay)/0.07)]" />

      <section className="space-y-6">
        <SectionTitle>{t('atm.disciplinePsych')}</SectionTitle>

        <PsychField label={t('atm.entryChecklist')} hint={t('atm.entryChecklistHint')}>
          <Checklist value={checklist} onChange={onChecklist} />
        </PsychField>

        <PsychField label={t('atm.mindset')} hint={t('atm.mindsetBeforeHint')}>
          <MoodChips presets={MINDSET_BEFORE} category="mindsetBefore" value={mindset} onChange={onMindset} />
          {riskFlagged && (
            <div className="mt-2 rounded-lg border border-down/30 bg-down/10 px-3 py-2 text-[12px] text-down">
              ⚠ {t('atm.riskEmotionWarn')}
            </div>
          )}
        </PsychField>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
          <PsychField label={t('atm.confidence')} hint={t('atm.confidenceHint')}>
            <Rating value={confidence} onChange={onConfidence} />
          </PsychField>
          <PsychField label={t('atm.tradeQuality')} hint={t('atm.tradeQualityHint')}>
            <GradeSelect value={quality} onChange={onQuality} />
          </PsychField>
        </div>
      </section>
    </div>
  )
}

const OUTCOME_META: Record<Outcome, { label: string; cls: string }> = {
  win:  { label: 'Win',  cls: 'bg-up/15 text-up' },
  lose: { label: 'Lose', cls: 'bg-down/15 text-down' },
  be:   { label: 'B/E',  cls: 'bg-[rgb(var(--overlay)/0.06)] text-ink-100' },
  open: { label: 'Open', cls: 'bg-accent-soft text-accent' },
  skip: { label: 'Skip', cls: 'bg-[rgb(var(--overlay)/0.05)] text-ink-100' },
}

function planInsight(
  outcome: Outcome | null,
  followedPlan: 'yes' | 'partly' | 'no' | null,
): { text: string; tone: 'up' | 'down' | 'accent' } | null {
  if (outcome == null || outcome === 'open' || followedPlan == null) return null
  if (followedPlan === 'partly')
    return { text: 'Partial adherence — tag exactly where you deviated so it doesn’t repeat.', tone: 'accent' }
  if (outcome === 'win' && followedPlan === 'no')
    return { text: 'Won, but you broke your plan — a lucky win, not a repeatable edge. Don’t reinforce it.', tone: 'down' }
  if (outcome === 'lose' && followedPlan === 'yes')
    return { text: 'A disciplined loss — you followed the plan. Losses like this are part of the edge, not a mistake.', tone: 'up' }
  if (outcome === 'win' && followedPlan === 'yes')
    return { text: 'Clean win with the plan followed. This is exactly what to repeat.', tone: 'up' }
  if (outcome === 'lose' && followedPlan === 'no')
    return { text: 'Plan broken and it lost — this is your highest-priority lesson below.', tone: 'down' }
  return null
}

function ResultContextBar({
  outcome,
  rr,
  estPnl,
  currency,
  rulesMet,
  rulesTotal,
  onGoToDetails,
}: {
  outcome: Outcome | null
  rr: number | null
  estPnl: number | null
  currency: Currency
  rulesMet: number
  rulesTotal: number
  onGoToDetails: () => void
}) {
  const { t } = useT()
  if (outcome == null) {
    return (
      <button
        type="button"
        onClick={onGoToDetails}
        className="flex w-full items-center justify-between gap-2 rounded-xl border border-dashed border-[rgb(var(--overlay)/0.12)] bg-[rgb(var(--overlay)/0.01)] px-4 py-3 text-left transition-colors hover:border-accent-dim/50 hover:bg-[rgb(var(--overlay)/0.03)]"
      >
        <span className="text-[12.5px] text-ink-100">{t('atm.outcomeNotSet')}</span>
        <span className="flex items-center gap-1 text-[12px] font-medium text-accent">
          {t('atm.setItInDetails')} <ArrowUpRight size={13} />
        </span>
      </button>
    )
  }
  const meta = OUTCOME_META[outcome]
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-[rgb(var(--overlay)/0.07)] bg-[rgb(var(--overlay)/0.02)] px-4 py-3">
      <span className={['inline-flex items-center rounded-md px-2 py-1 text-[12px] font-semibold', meta.cls].join(' ')}>
        {meta.label}
      </span>
      {outcome !== 'open' && (
        <>
          {rr != null && rr > 0 && (
            <span className="font-mono text-[13px] text-ink-100">{rr.toFixed(2)}R</span>
          )}
          {estPnl != null && (
            <span
              className={['font-mono text-[13px]', estPnl > 0 ? 'text-up' : estPnl < 0 ? 'text-down' : 'text-ink-100'].join(' ')}
            >
              {estPnl > 0 ? '+' : estPnl < 0 ? '−' : ''}
              {formatMoney(Math.abs(estPnl), currency)}
            </span>
          )}
        </>
      )}
      {rulesTotal > 0 && (
        <span className="ml-auto text-[11.5px] text-ink-100">
          {t('atm.rulesMet', { met: rulesMet, total: rulesTotal })}
        </span>
      )}
    </div>
  )
}

function MistakeChips({
  presets,
  category,
  value,
  onChange,
}: {
  presets: readonly string[]
  category: OptionCategory
  value: string[]
  onChange: (v: string[]) => void
}) {
  const { t, lang } = useT()
  const [customs, setCustoms] = useState<string[]>(() => getCustomOptions(category))
  const options = uniq([...presets, ...customs, ...value])
  const toggle = (o: string) =>
    onChange(value.includes(o) ? value.filter((x) => x !== o) : [...value, o])
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => {
        const active = value.includes(o)
        const isCustom = !presets.includes(o)
        return (
          <span key={o} className="group relative inline-flex">
            <button
              type="button"
              aria-pressed={active}
              onClick={() => toggle(o)}
              className={[
                'rounded-md border py-1.5 text-[12px] font-medium transition-colors',
                isCustom ? 'pl-3 pr-7' : 'px-3',
                active
                  ? 'border-down/45 bg-down/12 text-down'
                  : 'border-[rgb(var(--overlay)/0.08)] bg-[rgb(var(--overlay)/0.02)] text-ink-100 hover:bg-[rgb(var(--overlay)/0.05)] hover:text-ink-100',
              ].join(' ')}
            >
              {optionLabel(o, lang)}
            </button>
            {isCustom && (
              <button
                type="button"
                aria-label={t('atm.removeOption')}
                onClick={() => removeCustom(o, category, setCustoms, value, onChange)}
                className="absolute right-1 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full text-ink-100 transition-colors hover:bg-down/15 hover:text-down"
              >
                <X size={11} strokeWidth={2.5} />
              </button>
            )}
          </span>
        )
      })}
      <AddOption onAdd={(label) => commitCustom(label, presets, category, setCustoms, value, onChange)} />
    </div>
  )
}

function AfterView({
  outcome,
  rr,
  riskMoney,
  rewardMoney,
  currency,
  rulesMet,
  rulesTotal,
  onGoToDetails,
  onGoToCharts,
  hasResultShot,
  followedPlan,
  onFollowedPlan,
  mindset,
  onMindset,
  rating,
  onRating,
  mistakes,
  onMistakes,
  note,
  onNote,
}: {
  outcome: Outcome | null
  rr: number | null
  riskMoney: number | null
  rewardMoney: number | null
  currency: Currency
  rulesMet: number
  rulesTotal: number
  onGoToDetails: () => void
  onGoToCharts: () => void
  hasResultShot: boolean
  followedPlan: 'yes' | 'partly' | 'no' | null
  onFollowedPlan: (v: 'yes' | 'partly' | 'no' | null) => void
  mindset: string[]
  onMindset: (v: string[]) => void
  rating: number | null
  onRating: (v: number | null) => void
  mistakes: string[]
  onMistakes: (v: string[]) => void
  note: string
  onNote: (v: string) => void
}) {
  const { t } = useT()
  const estPnl =
    outcome === 'win'
      ? rewardMoney
      : outcome === 'lose'
        ? (riskMoney != null ? -riskMoney : null)
        : outcome === 'be'
          ? 0
          : null
  const insight = planInsight(outcome, followedPlan)
  const deviated = followedPlan === 'no' || followedPlan === 'partly'

  return (
    <div className="px-5 py-5">
      <ResultContextBar
        outcome={outcome}
        rr={rr}
        estPnl={estPnl}
        currency={currency}
        rulesMet={rulesMet}
        rulesTotal={rulesTotal}
        onGoToDetails={onGoToDetails}
      />

      <section className="mt-6 space-y-6">
        <SectionTitle>{t('atm.executionReview')}</SectionTitle>

        <PsychField label={t('atm.followPlan')}>
          <TileGroup<'yes' | 'partly' | 'no'>
            value={followedPlan}
            onChange={(v) => onFollowedPlan(v === followedPlan ? null : v)}
            cols={3}
            options={[
              { value: 'yes', label: t('atm.yes'), tone: 'up' },
              { value: 'partly', label: t('atm.partly') },
              { value: 'no', label: t('atm.no'), tone: 'down' },
            ]}
          />
        </PsychField>

        {insight && (
          <div
            className={[
              'flex items-start gap-2 rounded-lg border px-3 py-2.5 text-[12.5px] leading-snug',
              insight.tone === 'up'
                ? 'border-up/30 bg-up/10 text-up'
                : insight.tone === 'down'
                  ? 'border-down/30 bg-down/10 text-down'
                  : 'border-accent-dim/40 bg-accent-soft text-accent',
            ].join(' ')}
          >
            <Lightbulb size={14} strokeWidth={2} className="mt-px shrink-0" />
            <span>{insight.text}</span>
          </div>
        )}

        <PsychField label={t('atm.execution')} hint={t('atm.executionHint')}>
          <Rating value={rating} onChange={onRating} />
        </PsychField>
      </section>

      <div className="my-6 h-px bg-[rgb(var(--overlay)/0.07)]" />

      <section className="space-y-6">
        <SectionTitle>{t('atm.reflection')}</SectionTitle>

        <PsychField
          label={t('atm.whatWentWrong')}
          hint={deviated ? t('atm.whatWentWrongHintDeviated') : t('atm.whatWentWrongHint')}
        >
          <MistakeChips presets={MISTAKE_TAGS} category="mistakes" value={mistakes} onChange={onMistakes} />
        </PsychField>

        <PsychField label={t('atm.howDidItFeel')} hint={t('atm.howDidItFeelHint')}>
          <MoodChips presets={MINDSET_AFTER} category="mindsetAfter" value={mindset} onChange={onMindset} />
        </PsychField>

        <PsychField label={t('atm.reviewLessons')}>
          <AutoTextarea
            value={note}
            onChange={(e) => onNote(e.target.value)}
            placeholder={t('atm.reviewLessonsPlaceholder')}
            aria-label={t('atm.reviewLessonsAria')}
            className={psychArea}
          />
        </PsychField>

        <button
          type="button"
          onClick={onGoToCharts}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-[rgb(var(--overlay)/0.12)] bg-[rgb(var(--overlay)/0.01)] px-3 py-2.5 text-[12.5px] text-ink-100 transition-colors hover:border-white/20 hover:bg-[rgb(var(--overlay)/0.03)] hover:text-ink-100"
        >
          {hasResultShot ? <Check size={14} className="text-up" /> : <ImagePlus size={14} />}
          {hasResultShot ? t('atm.resultChartAttached') : t('atm.attachResultShot')}
        </button>
      </section>
    </div>
  )
}

function TileGroup<T extends string>({
  value,
  onChange,
  options,
  cols = 2,
}: {
  value: T | null
  onChange: (v: T) => void
  options: { value: T; label: string; Icon?: LucideIcon; dot?: string; tone?: 'up' | 'down' }[]
  cols?: 2 | 3 | 4 | 5
}) {
  const colClass = cols === 5 ? 'grid-cols-5' : cols === 4 ? 'grid-cols-4' : cols === 3 ? 'grid-cols-3' : 'grid-cols-2'
  return (
    <div className={`grid ${colClass} gap-2`}>
      {options.map((o) => {
        const active = o.value === value
        const activeCls =
          o.tone === 'up'
            ? 'border-up/40 bg-up/10 text-up'
            : o.tone === 'down'
              ? 'border-down/40 bg-down/10 text-down'
              : 'border-accent-dim bg-accent-soft text-accent'
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(o.value)}
            className={[
              'flex h-10 items-center justify-center gap-1.5 rounded-lg border text-[13px] font-medium transition-colors',
              active
                ? activeCls
                : 'border-[rgb(var(--overlay)/0.06)] bg-[rgb(var(--overlay)/0.02)] text-ink-100 hover:bg-[rgb(var(--overlay)/0.04)] hover:text-ink-100',
            ].join(' ')}
          >
            {o.dot && <span className="h-2 w-2 shrink-0 rounded-sm" style={{ background: o.dot }} />}
            {o.Icon && <o.Icon size={15} strokeWidth={2} />}
            <span>{o.label}</span>
          </button>
        )
      })}
    </div>
  )
}
