import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown, Check, Settings2, Copy, Plus, X, AlertTriangle } from 'lucide-react'
import Card from '../../components/Card'
import { useProfile } from '../../hooks/useProfile'
import { useAccounts } from '../../hooks/useAccounts'
import { useT } from '../../hooks/useT'
import { isAccountOpenForTrading } from '../../lib/accounts'
import { formatMoney, type Currency } from '../../lib/profile'
import {
  ASSET_CLASSES,
  assetClassMeta,
  computePosition,
  needsConversion,
  presetsFor,
  specsForSymbol,
  unitLabel,
  type AssetClass,
  type InstrumentPreset,
} from '../../lib/instruments'

const input =
  'w-full rounded-lg border border-[rgb(var(--overlay)/0.08)] bg-[rgb(var(--overlay)/0.02)] px-3 py-2 font-mono text-[14px] text-ink-50 placeholder:text-ink-400 focus:border-accent-dim focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none'

const num = (s: string) => {
  const n = parseFloat(String(s).replace(',', '.'))
  return Number.isFinite(n) ? n : 0
}

let legSeq = 0
const newLegId = () => `tp-${++legSeq}`

function fmtQty(n: number): string {
  if (!Number.isFinite(n)) return '—'
  const abs = Math.abs(n)
  const dp = abs >= 100 ? 2 : abs >= 1 ? 3 : abs >= 0.01 ? 5 : 8
  return n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: dp })
}

function fmtPrice(n: number, digits: number): string {
  return n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: digits })
}

function defaultStop(price: number, side: 'long' | 'short', digits: number): number {
  const d = price * 0.005
  const raw = side === 'long' ? price - d : price + d
  const f = Math.pow(10, digits)
  return Math.round(raw * f) / f
}

export default function CalculatorSection() {
  const { t } = useT()
  const [profile] = useProfile()
  const accounts = useAccounts()
  const currency = profile.currency

  const [assetClass, setAssetClass] = useState<AssetClass>('forex')
  const meta = assetClassMeta(assetClass)
  const presets = useMemo(() => presetsFor(assetClass), [assetClass])

  const first = presets[0]
  const [symbol, setSymbol] = useState(first.symbol)
  const [side, setSide] = useState<'long' | 'short'>('long')
  const [digits, setDigits] = useState(first.digits)
  const [quoteCurrency, setQuoteCurrency] = useState(first.quoteCurrency)

  const [contractSize, setContractSize] = useState(String(first.contractSize))
  const [pipSize, setPipSize] = useState(String(first.pipSize))
  const [leverage, setLeverage] = useState(String(meta.defaultLeverage))
  const [rate, setRate] = useState('')
  const [entry, setEntry] = useState(String(first.defaultPrice))
  const [stop, setStop] = useState(String(defaultStop(first.defaultPrice, 'long', first.digits)))
  const [takeProfit, setTakeProfit] = useState('')

  const [riskMode, setRiskMode] = useState<'percent' | 'money'>('percent')
  const [riskValue, setRiskValue] = useState('1')
  const [showSpecs, setShowSpecs] = useState(false)

  const [sizeMode, setSizeMode] = useState<'risk' | 'size'>('risk')
  const [fixedLots, setFixedLots] = useState('0.10')

  const [stopMode, setStopMode] = useState<'price' | 'points' | 'pct'>('price')

  const [tpLegs, setTpLegs] = useState<{ id: string; price: string; pct: string }[]>([])

  const [accountId, setAccountId] = useState<string | null>(null)
  const tradableAccounts = useMemo(
    () => accounts.filter(isAccountOpenForTrading),
    [accounts],
  )
  const selectedAccount = accountId ? tradableAccounts.find((account) => account.id === accountId) ?? null : null

  const balanceTouched = useRef(false)
  const [balance, setBalance] = useState(() => String(profile.capital))
  useEffect(() => {
    if (!balanceTouched.current) {
      setBalance(String(selectedAccount ? selectedAccount.capital : profile.capital))
    }
  }, [profile.capital, selectedAccount])

  useEffect(() => { setRate('') }, [quoteCurrency, currency])

  const applyPreset = (p: InstrumentPreset) => {
    setSymbol(p.symbol)
    setDigits(p.digits)
    setQuoteCurrency(p.quoteCurrency)
    setContractSize(String(p.contractSize))
    setPipSize(String(p.pipSize))
    setEntry(String(p.defaultPrice))
    setStop(String(defaultStop(p.defaultPrice, side, p.digits)))
    setTakeProfit('')
    setRate('')
  }

  const applyCustomSymbol = (s: string) => {
    const spec = specsForSymbol(s, assetClass)
    setSymbol(s)
    setDigits(spec.digits)
    setQuoteCurrency(spec.quoteCurrency)
    setContractSize(String(spec.contractSize))
    setPipSize(String(spec.pipSize))
    setEntry(String(spec.defaultPrice))
    setStop(String(defaultStop(spec.defaultPrice, side, spec.digits)))
    setTakeProfit('')
    setRate('')
    setShowSpecs(true)
  }

  const selectClass = (id: AssetClass) => {
    if (id === assetClass) return
    setAssetClass(id)
    const p = presetsFor(id)[0]
    setLeverage(String(assetClassMeta(id).defaultLeverage))
    applyPreset(p)
  }

  const result = useMemo(
    () =>
      computePosition({
        balance: num(balance),
        riskMode,
        riskValue: num(riskValue),
        sizeMode,
        fixedLots: num(fixedLots),
        side,
        entry: num(entry),
        stop: num(stop),
        takeProfit: takeProfit.trim() ? num(takeProfit) : null,
        contractSize: num(contractSize),
        pipSize: num(pipSize),
        leverage: num(leverage),
        quoteToAccountRate: num(rate),
      }),
    [balance, riskMode, riskValue, sizeMode, fixedLots, side, entry, stop, takeProfit, contractSize, pipSize, leverage, rate],
  )

  const conversion = needsConversion(quoteCurrency, currency)
  const stopPctOfEntry = num(entry) > 0 ? (result.stopDistance / num(entry)) * 100 : 0

  const blendedRR = useMemo(() => {
    const legs = tpLegs
      .map((l) => ({ price: num(l.price), pct: num(l.pct) }))
      .filter((l) => l.price > 0 && l.pct > 0)
    if (legs.length === 0 || result.stopDistance <= 0) return null
    let weightedR = 0
    let totalPct = 0
    for (const l of legs) {
      const correctSide = side === 'long' ? l.price > num(entry) : l.price < num(entry)
      if (!correctSide) continue
      const rewardDist = Math.abs(l.price - num(entry))
      weightedR += (rewardDist / result.stopDistance) * (l.pct / 100)
      totalPct += l.pct
    }
    return totalPct > 0 ? { rr: weightedR, closedPct: totalPct } : null
  }, [tpLegs, result.stopDistance, side, entry])

  const beWinRate = result.rr != null && result.rr > 0 ? 100 / (1 + result.rr) : null
  const marginPct = num(balance) > 0 ? (result.requiredMargin / num(balance)) * 100 : 0
  const rFrac = result.riskPctOfAccount / 100
  const lossStreakTo20 =
    rFrac > 0 && rFrac < 1 ? Math.ceil(Math.log(0.8) / Math.log(1 - rFrac)) : null

  const stopWrongSide =
    num(entry) > 0 && num(stop) > 0 &&
    (side === 'long' ? num(stop) >= num(entry) : num(stop) <= num(entry))
  const riskTooHigh = result.valid && result.riskPctOfAccount > 5
  const rateFailed = conversion && num(rate) <= 0
  const rateOk = !conversion || (num(rate) > 0)

  const stopFieldValue = (() => {
    if (stopMode === 'price') return stop
    const e = num(entry)
    if (e <= 0 || !stop.trim()) return ''
    const dist = Math.abs(e - num(stop))
    if (stopMode === 'points') return num(pipSize) > 0 ? String(+(dist / num(pipSize)).toFixed(2)) : ''
    return String(+((dist / e) * 100).toFixed(3))
  })()
  const onStopFieldChange = (raw: string) => {
    if (stopMode === 'price') {
      setStop(raw)
      return
    }
    const e = num(entry)
    const v = num(raw)
    if (e <= 0 || !raw.trim()) {
      setStop('')
      return
    }
    const dist = stopMode === 'points' ? v * num(pipSize) : (v / 100) * e
    const price = side === 'long' ? e - dist : e + dist
    const f = Math.pow(10, digits)
    setStop(String(Math.round(price * f) / f))
  }
  const stopUnitSuffix =
    stopMode === 'points' ? meta.pointLabel : stopMode === 'pct' ? '%' : ''

  const [copied, setCopied] = useState(false)
  const copySize = async () => {
    try {
      await navigator.clipboard.writeText(fmtQty(headlineValue))
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1400)
    } catch {
      // clipboard blocked — fail silently
    }
  }

  const headlineValue = meta.usesLots ? result.sizeLots : result.sizeUnits
  const headlineUnit = unitLabel(assetClass, symbol)
  const secondary: { k: string; v: string } = meta.usesLots
    ? assetClass === 'indices'
      ? { k: t('calc.pointValue'), v: formatMoney(result.pointValuePosition, currency) }
      : { k: assetClass === 'metals' ? t('calc.volumeOunces') : t('calc.volumeUnits'), v: fmtQty(result.sizeUnits) }
    : { k: t('calc.notional'), v: formatMoney(result.notional, currency) }

  return (
    <div className="pt-14 pb-3">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="mb-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-3"
      >
        <div>
          <h1 className="text-[32px] font-semibold leading-[0.96] tracking-[-0.04em] text-ink-50 sm:text-[38px] lg:text-[42px]">
            {t('calc.title')}
          </h1>
        </div>

        <div className="xp-segmented inline-flex flex-wrap rounded-full border border-control-border bg-[rgb(var(--overlay)/0.02)] p-1">
        {ASSET_CLASSES.map((c) => {
          const active = c.id === assetClass
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => selectClass(c.id)}
              aria-pressed={active}
              className={[
                'relative rounded-lg px-4 py-2 text-[12.5px] font-medium transition-colors',
                active ? 'text-secondary-foreground' : 'text-ink-100 hover:text-accent',
              ].join(' ')}
            >
              {active && (
                <motion.span
                  layoutId="calc-class-pill" data-segment-indicator
                  className="absolute inset-0 rounded-full bg-secondary"
                  transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                />
              )}
              <span className="relative z-10">{c.label}</span>
            </button>
          )
        })}
        </div>
      </motion.div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1.05fr_0.95fr]">
        <Card className="p-5">
          <div className="space-y-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1.4fr_1fr]">
              <FieldLabel label={t('calc.instrument')}>
                <InstrumentPicker
                  value={symbol}
                  presets={presets}
                  onSelectPreset={applyPreset}
                  onCustomSymbol={applyCustomSymbol}
                />
              </FieldLabel>
              <FieldLabel label={t('calc.side')}>
                <Segmented
                  value={side}
                  onChange={setSide}
                  options={[
                    { value: 'long', label: t('calc.long'), tone: 'up' },
                    { value: 'short', label: t('calc.short'), tone: 'down' },
                  ]}
                />
              </FieldLabel>
            </div>

            {tradableAccounts.length > 0 && (
              <FieldLabel label={t('calc.account')}>
                <div className="flex flex-wrap gap-1.5">
                  {tradableAccounts.map((a) => {
                    const active = accountId === a.id
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => {
                          balanceTouched.current = false
                          setAccountId(a.id)
                        }}
                        className={[
                          'flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12px] transition-colors',
                          active
                            ? 'border-accent-dim bg-accent-soft text-accent'
                            : 'border-[rgb(var(--overlay)/0.08)] bg-[rgb(var(--overlay)/0.02)] text-ink-100 hover:bg-[rgb(var(--overlay)/0.05)]',
                        ].join(' ')}
                      >
                        <span className="font-medium">{a.name}</span>
                        <span className="font-mono text-[10.5px] opacity-70">
                          {formatMoney(a.capital, currency, { compact: true })}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </FieldLabel>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FieldLabel label={t('calc.deposit')}>
                <div className="relative">
                  <input
                    type="number"
                    inputMode="decimal"
                    value={balance}
                    onChange={(e) => {
                      balanceTouched.current = true
                      setBalance(e.target.value)
                    }}
                    className={`${input} pr-9`}
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-ink-100">
                    {currency}
                  </span>
                </div>
              </FieldLabel>

              {sizeMode === 'risk' ? (
                <FieldLabel
                  label={t('calc.risk')}
                  right={
                    <Segmented
                      compact
                      value={riskMode}
                      onChange={setRiskMode}
                      options={[
                        { value: 'percent', label: '%' },
                        { value: 'money', label: currency },
                      ]}
                    />
                  }
                >
                  <div className="relative">
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      value={riskValue}
                      onChange={(e) => setRiskValue(e.target.value)}
                      className={`${input} pr-9`}
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-ink-100">
                      {riskMode === 'percent' ? '%' : currency}
                    </span>
                  </div>
                </FieldLabel>
              ) : (
                <FieldLabel label={t('calc.positionLots')}>
                  <div className="relative">
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      value={fixedLots}
                      onChange={(e) => setFixedLots(e.target.value)}
                      className={`${input} pr-12`}
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-ink-100">
                      {meta.lotLabel}
                    </span>
                  </div>
                </FieldLabel>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <Segmented
                compact
                value={sizeMode}
                onChange={setSizeMode}
                options={[
                  { value: 'risk', label: t('calc.sizeModeRisk') },
                  { value: 'size', label: t('calc.sizeModeSize') },
                ]}
              />
              {sizeMode === 'risk' && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {[0.25, 0.5, 1, 2, 3].map((p) => {
                    const active = riskMode === 'percent' && num(riskValue) === p
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => {
                          setRiskMode('percent')
                          setRiskValue(String(p))
                        }}
                        className={[
                          'rounded-full border border-control-border px-3 py-1 font-mono text-[11.5px] transition-colors',
                          active
                            ? 'bg-secondary text-secondary-foreground'
                            : 'border-[rgb(var(--overlay)/0.08)] bg-[rgb(var(--overlay)/0.02)] text-ink-100 hover:bg-[rgb(var(--overlay)/0.05)] hover:text-ink-100',
                        ].join(' ')}
                      >
                        {p}%
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <FieldLabel label={t('calc.entryPrice')}>
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  value={entry}
                  onChange={(e) => setEntry(e.target.value)}
                  className={input}
                />
              </FieldLabel>
              <FieldLabel
                label={t('calc.stopLoss')}
                right={
                  <Segmented
                    compact
                    value={stopMode}
                    onChange={setStopMode}
                    options={[
                      { value: 'price', label: t('calc.stopAsPrice') },
                      { value: 'points', label: t('calc.stopAsPoints') },
                      { value: 'pct', label: '%' },
                    ]}
                  />
                }
              >
                <div className="relative">
                  <input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    value={stopFieldValue}
                    onChange={(e) => onStopFieldChange(e.target.value)}
                    className={stopUnitSuffix ? `${input} pr-12` : input}
                  />
                  {stopUnitSuffix && (
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-ink-100">
                      {stopUnitSuffix}
                    </span>
                  )}
                </div>
              </FieldLabel>
              <FieldLabel label={t('calc.takeProfit')}>
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  value={takeProfit}
                  onChange={(e) => setTakeProfit(e.target.value)}
                  placeholder={t('calc.optional')}
                  className={input}
                />
              </FieldLabel>
            </div>

            <div className="rounded-lg border border-[rgb(var(--overlay)/0.05)] px-3.5 py-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-[0.14em] text-ink-100">
                  {t('calc.tpSplit')}
                </span>
                <div className="flex items-center gap-3">
                  {blendedRR && (
                    <span className="font-mono text-[11.5px] text-ink-100">
                      {t('calc.tpBlendedRR')}{' '}
                      <span className={blendedRR.rr >= 1 ? 'text-up' : 'text-down'}>
                        1 : {blendedRR.rr.toFixed(2)}
                      </span>
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setTpLegs((legs) => [...legs, { id: newLegId(), price: '', pct: '' }])
                    }
                    className="flex items-center gap-1 rounded-md px-2 py-1 text-[11.5px] text-accent transition-colors hover:bg-accent-soft"
                  >
                    <Plus size={12} />
                    {t('calc.tpAdd')}
                  </button>
                </div>
              </div>
              {tpLegs.length > 0 && (
                <div className="mt-2 space-y-1.5">
                  {tpLegs.map((leg) => (
                    <div key={leg.id} className="flex items-center gap-2">
                      <input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        value={leg.price}
                        onChange={(e) =>
                          setTpLegs((legs) =>
                            legs.map((l) => (l.id === leg.id ? { ...l, price: e.target.value } : l)),
                          )
                        }
                        placeholder={t('calc.takeProfit')}
                        className={`${input} flex-1`}
                      />
                      <div className="relative w-[110px] shrink-0">
                        <input
                          type="number"
                          inputMode="decimal"
                          step="any"
                          value={leg.pct}
                          onChange={(e) =>
                            setTpLegs((legs) =>
                              legs.map((l) => (l.id === leg.id ? { ...l, pct: e.target.value } : l)),
                            )
                          }
                          placeholder={t('calc.tpClosePct')}
                          className={`${input} pr-7`}
                        />
                        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-ink-100">
                          %
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTpLegs((legs) => legs.filter((l) => l.id !== leg.id))}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink-100 transition-colors hover:bg-down/15 hover:text-down"
                        aria-label="Remove target"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 rounded-lg border border-[rgb(var(--overlay)/0.06)] bg-[rgb(var(--overlay)/0.02)] px-3.5 py-2.5 text-[12px]">
              <span className="text-ink-100">{t('calc.stopDistance')}</span>
              <span className="font-mono text-ink-50">
                {result.stopDistance > 0 ? fmtPrice(result.stopDistance, digits) : '—'}
              </span>
              <span className="font-mono text-ink-100">
                {result.stopDistancePoints > 0 ? `${fmtQty(result.stopDistancePoints)} ${meta.pointLabel}.` : ''}
              </span>
              {stopPctOfEntry > 0 && (
                <span className="font-mono text-ink-100">{t('calc.pctOfEntry', { n: stopPctOfEntry.toFixed(2) })}</span>
              )}
            </div>

            {stopWrongSide && <RiskAlert text={t('calc.alertStopSide')} />}
            {rateFailed && (
              <RiskAlert text={t('calc.rateFailed', { pair: `${quoteCurrency}→${currency}` })} />
            )}
            {riskTooHigh && (
              <RiskAlert text={t('calc.alertHighRisk', { n: result.riskPctOfAccount.toFixed(1) })} />
            )}

            <div className="rounded-lg border border-[rgb(var(--overlay)/0.05)]">
              <button
                type="button"
                onClick={() => setShowSpecs((s) => !s)}
                className="flex w-full items-center justify-between px-3.5 py-2.5 text-left"
              >
                <span className="flex items-center gap-2 text-[12px] text-ink-100">
                  <Settings2 size={14} className="text-ink-100" />
                  {t('calc.contractSpecs')}
                </span>
                <ChevronDown
                  size={15}
                  className={['text-ink-100 transition-transform duration-200', showSpecs ? 'rotate-180' : ''].join(' ')}
                />
              </button>
              <AnimatePresence initial={false}>
                {showSpecs && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                    className="overflow-hidden"
                  >
                    <div className="grid grid-cols-2 gap-3 border-t border-[rgb(var(--overlay)/0.05)] p-3.5 sm:grid-cols-4">
                      <FieldLabel label={t('calc.contractSize')}>
                        <input
                          type="number"
                          inputMode="decimal"
                          value={contractSize}
                          onChange={(e) => setContractSize(e.target.value)}
                          className={input}
                        />
                      </FieldLabel>
                      <FieldLabel label={t('calc.step', { unit: meta.pointLabel })}>
                        <input
                          type="number"
                          inputMode="decimal"
                          step="any"
                          value={pipSize}
                          onChange={(e) => setPipSize(e.target.value)}
                          className={input}
                        />
                      </FieldLabel>
                      <FieldLabel label={t('calc.leverage')}>
                        <div className="relative">
                          <input
                            type="number"
                            inputMode="numeric"
                            value={leverage}
                            onChange={(e) => setLeverage(e.target.value)}
                            className={`${input} pl-7`}
                          />
                          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[12px] text-ink-100">
                            ×
                          </span>
                        </div>
                      </FieldLabel>
                      <FieldLabel
                        label={conversion ? t('calc.ratePair', { from: quoteCurrency, to: currency }) : t('calc.quoteRate')}
                      >
                        <input
                          type="number"
                          inputMode="decimal"
                          step="any"
                          value={rate}
                          onChange={e => setRate(e.target.value)}
                          disabled={!conversion}
                          className={[input, conversion ? '' : 'opacity-40'].join(' ')}
                        />
                      </FieldLabel>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </Card>

        <Card delay={0.08} className="self-start p-5 lg:sticky lg:top-4">
          {(result.valid && rateOk) ? (
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between">
                  <div className="text-[10px] uppercase tracking-[0.2em] text-ink-100">{t('calc.positionSize')}</div>
                  <button
                    type="button"
                    onClick={copySize}
                    className="-mr-1 flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.05)] hover:text-ink-50"
                  >
                    {copied ? <Check size={12} className="text-up" /> : <Copy size={12} />}
                    {copied ? t('calc.copied') : t('calc.copy')}
                  </button>
                </div>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <span className="font-mono text-[44px] leading-none tracking-tight text-ink-50">
                    {fmtQty(headlineValue)}
                  </span>
                  <span className="text-[18px] text-ink-100">{headlineUnit}</span>
                </div>
                <div className="mt-2 text-[12px] text-ink-100">
                  {secondary.k}: <span className="font-mono text-ink-100">{secondary.v}</span>
                </div>
              </div>

              <RiskRewardBar
                riskMoney={result.riskMoney}
                reward={result.potentialProfit}
                rr={result.rr}
                currency={currency}
                t={t}
              />

              <div className="grid grid-cols-3 gap-2">
                <StatTile
                  label={t('calc.beWinRate')}
                  value={beWinRate != null ? `${beWinRate.toFixed(0)}%` : '—'}
                  hint={t('calc.beWinRateHint')}
                />
                <StatTile
                  label={t('calc.marginUsed')}
                  value={`${marginPct.toFixed(marginPct >= 10 ? 0 : 1)}%`}
                  hint={t('calc.marginUsedHint')}
                  warn={marginPct > 100}
                  warnText={t('calc.marginWarn')}
                />
                <StatTile
                  label={t('calc.lossStreak')}
                  value={lossStreakTo20 != null ? `${lossStreakTo20}×` : '—'}
                  hint={t('calc.lossStreakHint')}
                />
              </div>

              <div className="h-px bg-[rgb(var(--overlay)/0.06)]" />

              <div className="space-y-3.5">
                <ResultRow
                  k={t('calc.riskPerTrade')}
                  v={formatMoney(result.riskMoney, currency)}
                  sub={t('calc.pctOfDeposit', { n: result.riskPctOfAccount.toFixed(2) })}
                />
                <ResultRow
                  k={t('calc.pointValue')}
                  v={formatMoney(result.pointValuePosition, currency)}
                  sub={t('calc.perUnitWholePosition', { unit: meta.pointLabel })}
                />
                <ResultRow k={t('calc.notional')} v={formatMoney(result.notional, currency)} />
                <ResultRow
                  k={t('calc.margin')}
                  v={formatMoney(result.requiredMargin, currency)}
                  sub={t('calc.leverageX', { n: num(leverage) || 1 })}
                />
              </div>

              <p className="text-[11px] leading-relaxed text-ink-100">
                {t('calc.formula')}
              </p>
            </div>
          ) : conversion && !rateOk ? (
            <div className="flex min-h-[260px] flex-col items-center justify-center gap-2 text-center">
              <span className="text-[13px] text-ink-100">
                {t('calc.rateFailed', { pair: `${quoteCurrency}→${currency}` })}
              </span>
            </div>
          ) : (
            <div className="flex min-h-[260px] flex-col items-center justify-center gap-2 text-center">
              <span className="text-[13px] text-ink-100">
                {result.reason === 'risk'
                  ? t('calc.invalidRisk')
                  : result.reason === 'contract'
                    ? t('calc.invalidContract')
                    : t('calc.invalidPrices')}
              </span>
              <span className="text-[11.5px] text-ink-100">
                {t('calc.autoHint')}
              </span>
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}


function RiskAlert({ text }: { text: string }) {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-down/30 bg-down/10 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-down">
      <AlertTriangle size={14} className="mt-px shrink-0" />
      <span>{text}</span>
    </div>
  )
}

function FieldLabel({
  label,
  right,
  children,
}: {
  label: string
  right?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="flex h-7 items-center justify-between text-[10px] uppercase tracking-[0.16em] text-ink-100">
        <span>{label}</span>
        {right}
      </span>
      {children}
    </label>
  )
}

function Segmented<T extends string>({
  value,
  onChange,
  options,
  compact,
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: string; tone?: 'up' | 'down' }[]
  compact?: boolean
}) {
  return (
    <div className={['xp-rounded-group flex rounded-full border border-control-border bg-[rgb(var(--overlay)/0.02)] p-1', compact ? '' : ''].join(' ')}>
      {options.map((o) => {
        const active = o.value === value
        const activeClass = active
          ? o.tone === 'up'
            ? 'bg-up/15 text-up'
            : o.tone === 'down'
              ? 'bg-down/15 text-down'
              : 'bg-secondary text-secondary-foreground'
          : 'text-ink-100 hover:bg-[rgb(var(--overlay)/0.03)] hover:text-ink-100'
        return (
          <button aria-pressed={active}
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            className={[
              'flex-1 rounded-full font-medium transition-colors',
              compact ? 'px-2.5 py-1 text-[11px]' : 'py-2 text-[12px]',
              activeClass,
            ].join(' ')}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

function ResultRow({
  k,
  v,
  sub,
  tone,
}: {
  k: string
  v: string
  sub?: string
  tone?: 'up' | 'down'
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-[12.5px] text-ink-100">{k}</span>
      <div className="text-right">
        <div
          className={[
            'font-mono text-[16px]',
            tone === 'up' ? 'text-up' : tone === 'down' ? 'text-down' : 'text-ink-50',
          ].join(' ')}
        >
          {v}
        </div>
        {sub && <div className="text-[10.5px] text-ink-100">{sub}</div>}
      </div>
    </div>
  )
}

function RiskRewardBar({
  riskMoney,
  reward,
  rr,
  currency,
  t,
}: {
  riskMoney: number
  reward: number | null
  rr: number | null
  currency: Currency
  t: (k: string, vars?: Record<string, string | number>) => string
}) {
  const hasTP = rr != null && rr > 0 && reward != null
  const riskW = hasTP ? 1 / (1 + rr) : 1
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between text-[11px]">
        <span className="flex items-center gap-1.5 text-down">
          <span className="h-1.5 w-1.5 rounded-full bg-down" />
          {t('calc.riskZone')} <span className="font-mono">−{formatMoney(riskMoney, currency)}</span>
        </span>
        {hasTP ? (
          <span className="flex items-center gap-1.5 text-up">
            {t('calc.rewardZone')} <span className="font-mono">+{formatMoney(reward, currency)}</span>
            <span className="h-1.5 w-1.5 rounded-full bg-up" />
          </span>
        ) : (
          <span className="font-mono text-ink-100">{t('calc.rewardZone')} —</span>
        )}
      </div>
      <div className="flex h-2.5 overflow-hidden rounded-full bg-ink-700">
        <div className="h-full bg-down/80" style={{ width: `${riskW * 100}%` }} />
        {hasTP && <div className="h-full bg-up/80" style={{ width: `${(1 - riskW) * 100}%` }} />}
      </div>
      {hasTP && (
        <div className="mt-2 flex items-center justify-center gap-2">
          <span className="text-[9.5px] font-medium uppercase tracking-[0.18em] text-ink-100">R : R</span>
          <span className="font-mono text-[15px] font-medium tracking-tight text-ink-50">
            1&nbsp;:&nbsp;{rr.toFixed(2)}
          </span>
        </div>
      )}
    </div>
  )
}

function StatTile({
  label,
  value,
  hint,
  warn,
  warnText,
}: {
  label: string
  value: string
  hint: string
  warn?: boolean
  warnText?: string
}) {
  return (
    <div className="rounded-lg border border-[rgb(var(--overlay)/0.06)] bg-[rgb(var(--overlay)/0.02)] px-2 py-2.5 text-center">
      <div className={['font-mono text-[18px] leading-none', warn ? 'text-down' : 'text-ink-50'].join(' ')}>
        {value}
      </div>
      <div className="mt-1.5 text-[9px] font-medium uppercase leading-tight tracking-[0.1em] text-ink-100">
        {label}
      </div>
      <div className="mt-0.5 text-[9.5px] leading-tight text-ink-100">{warn ? warnText : hint}</div>
    </div>
  )
}

function InstrumentPicker({
  value,
  presets,
  onSelectPreset,
  onCustomSymbol,
}: {
  value: string
  presets: InstrumentPreset[]
  onSelectPreset: (p: InstrumentPreset) => void
  onCustomSymbol: (s: string) => void
}) {
  const { t } = useT()
  const [open, setOpen] = useState(false)
  const [filter, setFilter] = useState('')
  const triggerRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) {
      setFilter('')
      return
    }
    const onDown = (e: MouseEvent) => {
      if (popoverRef.current?.contains(e.target as Node)) return
      if (triggerRef.current?.contains(e.target as Node)) return
      setOpen(false)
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

  const normalized = filter.trim().toUpperCase()
  const filtered = normalized
    ? presets.filter((p) => p.symbol.includes(normalized) || p.name.toUpperCase().includes(normalized))
    : presets
  const exact = presets.some((p) => p.symbol === normalized)
  const showCustom = normalized.length > 0 && !exact

  const pick = (p: InstrumentPreset) => {
    onSelectPreset(p)
    setOpen(false)
  }
  const pickCustom = () => {
    onCustomSymbol(normalized)
    setOpen(false)
  }

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={[
          'flex w-full items-center justify-between gap-2 rounded-lg border bg-[rgb(var(--overlay)/0.02)] px-3 py-2 text-left font-mono text-[14px] text-ink-50 transition-colors',
          open ? 'border-accent-dim bg-[rgb(var(--overlay)/0.04)]' : 'border-[rgb(var(--overlay)/0.08)] hover:bg-[rgb(var(--overlay)/0.04)]',
        ].join(' ')}
      >
        <span className="truncate">{value}</span>
        <ChevronDown
          size={15}
          className={['shrink-0 text-ink-100 transition-transform duration-200', open ? 'rotate-180' : ''].join(' ')}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            ref={popoverRef}
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
            className="absolute left-0 right-0 top-[calc(100%+6px)] z-[90] overflow-hidden rounded-lg border border-[rgb(var(--overlay)/0.08)] bg-ink-800/95 shadow-[0_20px_60px_-20px_rgba(0,0,0,0.7)] backdrop-blur-xl"
            style={{ transformOrigin: 'top center' }}
          >
            <div className="border-b border-[rgb(var(--overlay)/0.05)] p-2">
              <input
                autoFocus
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    if (filtered.length > 0) pick(filtered[0])
                    else if (showCustom) pickCustom()
                  }
                }}
                placeholder={t('calc.searchOrCustom')}
                className="w-full rounded-md bg-[rgb(var(--overlay)/0.03)] px-3 py-1.5 font-mono text-[12.5px] text-ink-50 placeholder:font-sans placeholder:text-ink-400 focus:bg-[rgb(var(--overlay)/0.05)] focus:outline-none"
              />
            </div>
            <div className="max-h-[300px] overflow-y-auto py-1">
              {filtered.length === 0 && !showCustom && (
                <div className="px-3 py-4 text-center text-[12px] text-ink-100">{t('calc.nothingFound')}</div>
              )}
              {filtered.map((p) => {
                const isActive = p.symbol === value
                return (
                  <button
                    key={p.symbol}
                    type="button"
                    onClick={() => pick(p)}
                    className={[
                      'mx-1 flex w-[calc(100%-8px)] items-center justify-between rounded-md px-2.5 py-2 text-left transition-colors',
                      isActive ? 'bg-accent-soft' : 'hover:bg-[rgb(var(--overlay)/0.04)]',
                    ].join(' ')}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span className={['font-mono text-[12.5px]', isActive ? 'text-accent' : 'text-ink-100'].join(' ')}>
                        {p.symbol}
                      </span>
                      <span className="truncate text-[11.5px] text-ink-100">{p.name}</span>
                    </span>
                    {isActive && <Check size={13} className="shrink-0 text-accent" />}
                  </button>
                )
              })}
              {showCustom && (
                <button
                  type="button"
                  onClick={pickCustom}
                  className="mt-1 flex w-full items-center gap-2 border-t border-[rgb(var(--overlay)/0.05)] px-3 py-2 text-left text-[12px] text-accent transition-colors hover:bg-accent-soft"
                >
                  <span>{t('calc.customSymbol')}</span>
                  <span className="font-mono">«{normalized}»</span>
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
