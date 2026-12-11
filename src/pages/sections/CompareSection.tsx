import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import Card from '../../components/Card'
import AccountFilter from '../../components/AccountFilter'
import { useT } from '../../hooks/useT'
import { useTrades } from '../../hooks/useTrades'
import { useAccounts } from '../../hooks/useAccounts'
import { useProfile } from '../../hooks/useProfile'
import { pnlFor } from '../../hooks/useDashboardData'
import { formatMoney } from '../../lib/profile'
import { localeOf } from '../../lib/i18n'
import type { ComputedTrade } from '../../lib/trades'

type PType = 'day' | 'week' | 'month' | 'quarter' | 'year'
const PTYPES: PType[] = ['day', 'week', 'month', 'quarter', 'year']

function localKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function periodBounds(type: PType, ref: Date, locale: string): { startKey: string; endKey: string; label: string } {
  const y = ref.getFullYear()
  const m = ref.getMonth()
  const d = ref.getDate()
  if (type === 'day') {
    const dt = new Date(y, m, d)
    return { startKey: localKey(dt), endKey: localKey(dt), label: dt.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' }) }
  }
  if (type === 'week') {
    const dow = (ref.getDay() + 6) % 7
    const mon = new Date(y, m, d - dow)
    const sun = new Date(y, m, d - dow + 6)
    const fmt = (x: Date) => x.toLocaleDateString(locale, { day: 'numeric', month: 'short' })
    return { startKey: localKey(mon), endKey: localKey(sun), label: `${fmt(mon)} – ${fmt(sun)}` }
  }
  if (type === 'month') {
    const first = new Date(y, m, 1)
    const last = new Date(y, m + 1, 0)
    const s = first.toLocaleDateString(locale, { month: 'long', year: 'numeric' })
    return { startKey: localKey(first), endKey: localKey(last), label: s.charAt(0).toUpperCase() + s.slice(1) }
  }
  if (type === 'quarter') {
    const q = Math.floor(m / 3)
    const first = new Date(y, q * 3, 1)
    const last = new Date(y, q * 3 + 3, 0)
    return { startKey: localKey(first), endKey: localKey(last), label: `Q${q + 1} ${y}` }
  }
  const first = new Date(y, 0, 1)
  const last = new Date(y, 11, 31)
  return { startKey: localKey(first), endKey: localKey(last), label: String(y) }
}

function stepRef(type: PType, ref: Date, delta: number): Date {
  const y = ref.getFullYear()
  const m = ref.getMonth()
  const d = ref.getDate()
  if (type === 'day') return new Date(y, m, d + delta)
  if (type === 'week') return new Date(y, m, d + delta * 7)
  if (type === 'month') return new Date(y, m + delta, 1)
  if (type === 'quarter') return new Date(y, m + delta * 3, 1)
  return new Date(y + delta, m, 1)
}

interface PeriodStats {
  net: number
  netPct: number
  trades: number
  winRate: number
  winDays: number
  loseDays: number
  avg: number
  profitFactor: number
  bestDay: number
  worstDay: number
}

function aggregate(
  trades: ComputedTrade[],
  capFor: (t: ComputedTrade) => number,
  startKey: string,
  endKey: string,
): PeriodStats {
  const byDay = new Map<string, number>()
  let net = 0
  let netPct = 0
  let n = 0
  let wins = 0
  let losses = 0
  let grossWin = 0
  let grossLoss = 0
  for (const tr of trades) {
    if (tr.status !== 'closed') continue
    if (tr.date < startKey || tr.date > endKey) continue
    const cap = capFor(tr)
    const p = pnlFor(tr, cap) ?? 0
    net += p
    netPct += cap > 0 ? (p / cap) * 100 : 0
    n += 1
    if (tr.effectiveResult === 'win') wins++
    else if (tr.effectiveResult === 'lose') losses++
    if (p > 0) grossWin += p
    else if (p < 0) grossLoss += -p
    byDay.set(tr.date, (byDay.get(tr.date) ?? 0) + p)
  }
  let winDays = 0
  let loseDays = 0
  let bestDay = 0
  let worstDay = 0
  for (const v of byDay.values()) {
    if (v > 0) winDays++
    else if (v < 0) loseDays++
    if (v > bestDay) bestDay = v
    if (v < worstDay) worstDay = v
  }
  return {
    net,
    netPct,
    trades: n,
    winRate: wins + losses > 0 ? (wins / (wins + losses)) * 100 : 0,
    winDays,
    loseDays,
    avg: n > 0 ? net / n : 0,
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? Infinity : 0,
    bestDay,
    worstDay,
  }
}

export default function CompareSection() {
  const { t, lang } = useT()
  const locale = localeOf(lang)
  const trades = useTrades()
  const accounts = useAccounts()
  const [profile] = useProfile()
  const currency = profile.currency

  const [mode, setMode] = useState<'periods' | 'trader'>('periods')
  const [display, setDisplay] = useState<'money' | 'pct'>('money')
  const [accountFilter, setAccountFilter] = useState<string | null>(null)
  const [aType, setAType] = useState<PType>('month')
  const [bType, setBType] = useState<PType>('month')
  const [aRef, setARef] = useState<Date | null>(null)
  const [bRef, setBRef] = useState<Date | null>(null)

  const capFor = useMemo(() => {
    const m = new Map(accounts.map((a) => [a.id, a.capital]))
    return (tr: ComputedTrade) => (tr.accountId ? m.get(tr.accountId) : null) ?? profile.capital
  }, [accounts, profile.capital])

  const filtered = useMemo(
    () => (accountFilter ? trades.filter((tr) => tr.accountId === accountFilter) : trades),
    [trades, accountFilter],
  )

  const latestRef = useMemo(() => {
    const dates = trades.filter((t) => t.status === 'closed').map((t) => t.date)
    const latest = dates.length ? dates.reduce((a, b) => (a > b ? a : b)) : null
    return latest ? new Date(latest + 'T00:00:00') : new Date()
  }, [trades])
  const aRefEff = aRef ?? latestRef
  const bRefEff = bRef ?? stepRef('month', latestRef, -1)

  const aB = periodBounds(aType, aRefEff, locale)
  const bB = periodBounds(bType, bRefEff, locale)
  const aStats = useMemo(() => aggregate(filtered, capFor, aB.startKey, aB.endKey), [filtered, capFor, aB.startKey, aB.endKey])
  const bStats = useMemo(() => aggregate(filtered, capFor, bB.startKey, bB.endKey), [filtered, capFor, bB.startKey, bB.endKey])

  const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${formatMoney(Math.abs(n), currency)}`
  const pctStr = (p: number) => `${p > 0 ? '+' : p < 0 ? '−' : ''}${Math.abs(p).toFixed(2)}%`
  const moneyMag = (v: number) => formatMoney(Math.round(Math.abs(v)), currency)

  type Fmt = { val: (v: number) => string; mag: (v: number) => string }
  const moneyFmt: Fmt = { val: signed, mag: moneyMag }
  const pctFmt: Fmt = { val: pctStr, mag: (v) => `${Math.abs(v).toFixed(1)}%` }
  const intFmt: Fmt = { val: (v) => String(Math.round(v)), mag: (v) => String(Math.round(Math.abs(v))) }
  const wrFmt: Fmt = { val: (v) => `${Math.round(v)}%`, mag: (v) => `${Math.round(Math.abs(v))}pp` }
  const pfFmt: Fmt = { val: (v) => (v === Infinity ? '∞' : v === 0 ? '—' : v.toFixed(2)), mag: (v) => Math.abs(v).toFixed(2) }

  const netFmt: Fmt = display === 'money' ? moneyFmt : pctFmt
  const aNet = display === 'money' ? aStats.net : aStats.netPct
  const bNet = display === 'money' ? bStats.net : bStats.netPct

  interface Row {
    label: string
    aNum: number
    bNum: number
    fmt: Fmt
    higher: boolean | null
    sign?: boolean
    hero?: boolean
  }
  const rows: Row[] = [
    { label: t('cal.net'), aNum: aNet, bNum: bNet, fmt: netFmt, higher: true, sign: true, hero: true },
    { label: t('cal.winRate'), aNum: aStats.winRate, bNum: bStats.winRate, fmt: wrFmt, higher: true },
    { label: t('cal.trades'), aNum: aStats.trades, bNum: bStats.trades, fmt: intFmt, higher: null },
    { label: t('cal.winDays'), aNum: aStats.winDays, bNum: bStats.winDays, fmt: intFmt, higher: true },
    { label: t('cal.loseDays'), aNum: aStats.loseDays, bNum: bStats.loseDays, fmt: intFmt, higher: false },
    { label: t('cmp.avgTrade'), aNum: aStats.avg, bNum: bStats.avg, fmt: moneyFmt, higher: true, sign: true },
    { label: t('cmp.profitFactor'), aNum: aStats.profitFactor, bNum: bStats.profitFactor, fmt: pfFmt, higher: true },
    { label: t('cal.bestDay'), aNum: aStats.bestDay, bNum: bStats.bestDay, fmt: moneyFmt, higher: true, sign: true },
    { label: t('cal.worstDay'), aNum: aStats.worstDay, bNum: bStats.worstDay, fmt: moneyFmt, higher: true, sign: true },
  ]

  return (
    <div className="pt-14 pb-6">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div>
          <h1 className="text-[32px] font-semibold leading-[0.96] tracking-[-0.04em] text-ink-50 sm:text-[38px] lg:text-[42px]">
            {t('cmp.title')}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="xp-segmented flex items-center rounded-lg border border-[rgb(var(--overlay)/0.08)] bg-[rgb(var(--overlay)/0.02)] p-0.5">
            {(['periods', 'trader'] as const).map((md) => (
              <button aria-pressed={mode === md}
                key={md}
                type="button"
                onClick={() => setMode(md)}
                className={[
                  'rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors',
                  mode === md ? 'bg-[rgb(var(--overlay)/0.10)] text-ink-50' : 'text-ink-100 hover:text-ink-100',
                ].join(' ')}
              >
                {md === 'periods' ? t('cmp.modePeriods') : t('cmp.modeTrader')}
              </button>
            ))}
          </div>
          {accounts.length > 1 && (
            <AccountFilter accounts={accounts} value={accountFilter} onChange={setAccountFilter} allLabel={t('cal.allAccounts')} />
          )}
          {mode === 'periods' && (
            <div className="xp-segmented flex items-center rounded-lg border border-[rgb(var(--overlay)/0.08)] bg-[rgb(var(--overlay)/0.02)] p-0.5">
              {(['money', 'pct'] as const).map((m) => (
                <button aria-pressed={display === m}
                  key={m}
                  type="button"
                  onClick={() => setDisplay(m)}
                  className={[
                    'rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors',
                    display === m ? 'bg-[rgb(var(--overlay)/0.10)] text-ink-50' : 'text-ink-100 hover:text-ink-100',
                  ].join(' ')}
                >
                  {m === 'money' ? currency : '%'}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {mode === 'trader' ? (
        <TraderComingSoon />
      ) : (
      <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <PeriodPicker
          tag={t('cmp.periodA')}
          tagTone="a"
          type={aType}
          label={aB.label}
          onType={setAType}
          onStep={(d) => setARef(stepRef(aType, aRefEff, d))}
        />
        <PeriodPicker
          tag={t('cmp.periodB')}
          tagTone="b"
          type={bType}
          label={bB.label}
          onType={setBType}
          onStep={(d) => setBRef(stepRef(bType, bRefEff, d))}
        />
      </div>

      <Card className="mt-3 p-2 sm:p-4">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 border-b border-[rgb(var(--overlay)/0.06)] px-2 pb-2">
          <div className="truncate text-right text-[11px] font-medium text-ink-100">{aB.label}</div>
          <div className="w-[112px] text-center text-[10px] uppercase tracking-[0.14em] text-ink-100">{t('cmp.vs')}</div>
          <div className="truncate text-left text-[11px] font-medium text-ink-100">{bB.label}</div>
        </div>
        <div className="divide-y divide-[rgb(var(--overlay)/0.04)]">
          {rows.map((r) => (
            <MetricRow key={r.label} row={r} signedColor={(v) => (v > 0 ? 'text-up' : v < 0 ? 'text-down' : 'text-ink-100')} />
          ))}
        </div>
      </Card>
      </>
      )}
    </div>
  )
}


function PeriodPicker({
  tag,
  tagTone,
  type,
  label,
  onType,
  onStep,
}: {
  tag: string
  tagTone: 'a' | 'b'
  type: PType
  label: string
  onType: (t: PType) => void
  onStep: (delta: number) => void
}) {
  return (
    <Card className="p-4">
      <div className="mb-3 flex items-center gap-2">
        <span
          className={[
            'rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em]',
            tagTone === 'a' ? 'bg-accent-soft text-accent' : 'bg-[rgb(var(--overlay)/0.06)] text-ink-100',
          ].join(' ')}
        >
          {tag}
        </span>
        <div className="xp-segmented ml-auto flex items-center rounded-lg border border-[rgb(var(--overlay)/0.08)] bg-[rgb(var(--overlay)/0.02)] p-0.5">
          {PTYPES.map((pt) => (
            <button aria-pressed={type === pt}
              key={pt}
              type="button"
              onClick={() => onType(pt)}
              className={[
                'rounded-md px-2 py-0.5 text-[11px] font-medium uppercase transition-colors',
                type === pt ? 'bg-[rgb(var(--overlay)/0.10)] text-ink-50' : 'text-ink-100 hover:text-ink-100',
              ].join(' ')}
            >
              {pt[0]}
            </button>
          ))}
        </div>
      </div>
      <div className="xp-segmented flex items-center justify-between gap-2 rounded-lg border border-[rgb(var(--overlay)/0.06)] bg-[rgb(var(--overlay)/0.02)] p-1">
        <button
          type="button"
          onClick={() => onStep(-1)}
          className="flex h-7 w-7 items-center justify-center rounded-md text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.05)] hover:text-ink-50"
          aria-label="Previous"
        >
          <ChevronLeft size={15} />
        </button>
        <span className="truncate text-center text-[13.5px] font-medium text-ink-50">{label}</span>
        <button
          type="button"
          onClick={() => onStep(1)}
          className="flex h-7 w-7 items-center justify-center rounded-md text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.05)] hover:text-ink-50"
          aria-label="Next"
        >
          <ChevronRight size={15} />
        </button>
      </div>
    </Card>
  )
}

function MetricRow({
  row,
  signedColor,
}: {
  row: {
    label: string
    aNum: number
    bNum: number
    fmt: { val: (v: number) => string; mag: (v: number) => string }
    higher: boolean | null
    sign?: boolean
    hero?: boolean
  }
  signedColor: (v: number) => string
}) {
  const { label, aNum, bNum, fmt, higher, sign, hero } = row
  const finite = Number.isFinite(aNum) && Number.isFinite(bNum)
  const diff = aNum - bNum
  const better = higher === null || diff === 0 || !finite ? null : (diff > 0) === higher
  const deltaTone = better === null ? 'text-ink-100' : better ? 'text-up' : 'text-down'
  const valueClass = (v: number) => (sign ? signedColor(v) : 'text-ink-50')
  const size = hero ? 'text-[20px]' : 'text-[15px]'
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-2 py-2.5">
      <div className={['truncate text-right font-mono', size, valueClass(aNum)].join(' ')}>{fmt.val(aNum)}</div>
      <div className="flex w-[112px] flex-col items-center">
        <span className="text-[9.5px] uppercase tracking-[0.1em] text-ink-100">{label}</span>
        {finite && diff !== 0 && (
          <span className={['mt-0.5 font-mono text-[11px]', deltaTone].join(' ')}>
            {diff > 0 ? '▲' : '▼'} {fmt.mag(diff)}
          </span>
        )}
      </div>
      <div className={['truncate text-left font-mono', size, valueClass(bNum)].join(' ')}>{fmt.val(bNum)}</div>
    </div>
  )
}

function TraderComingSoon() {
  const { t } = useT()
  return (
    <Card className="flex items-center justify-center py-16 text-center">
      <span className="text-[13px] text-ink-100">{t('cmp.soon')}</span>
    </Card>
  )
}
