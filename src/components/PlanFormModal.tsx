import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { X } from 'lucide-react'
import DatePicker from './DatePicker'
import TickerPicker from './TickerPicker'
import TickerLogo from './TickerLogo'
import NumberField from './NumberField'
import { PLAN_EDITOR_COPY } from './planEditorCopy'
import { PUBLIC_PLAN_COPY } from './public-plan/publicPlanCopy'
import { useT } from '../hooks/useT'
import { useTheme } from '../hooks/useTheme'
import { useFocusTrap } from '../hooks/useFocusTrap'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'
import { localeOf } from '../lib/i18n'
import { isReadonlyDemo } from '../lib/demoSession'
import { forgetTicker, getTickers, rememberTicker } from '../lib/tickers'
import { NARRATIVES, newPlanId, parseIsoLocal, periodRange, type PlanNarrative, type PlanPeriod, type TradingPlan } from '../lib/tradingPlans'
import './planDocument.css'
import './PlanFormModal.css'

interface Props {
  open: boolean
  onClose: () => void
  onSave: (plan: TradingPlan) => void
  editPlan?: TradingPlan | null
}
const PERIODS: PlanPeriod[] = ['day', 'week', 'month']

export default function PlanFormModal({ open: requestedOpen, onClose, onSave, editPlan }: Props) {
  const open = requestedOpen && !isReadonlyDemo()
  return <AnimatePresence>{open && <PlanParameters key={editPlan?.id ?? 'new'} onClose={onClose} onSave={onSave} editPlan={editPlan} />}</AnimatePresence>
}

function PlanParameters({ onClose, onSave, editPlan }: Omit<Props, 'open'>) {
  const { t, lang } = useT()
  const { theme } = useTheme()
  const dialogRef = useRef<HTMLDivElement>(null)
  useFocusTrap(dialogRef, true)
  useBodyScrollLock(true)
  const [period, setPeriod] = useState<PlanPeriod>(editPlan?.period ?? 'week')
  const [dateFrom, setDateFrom] = useState(() => editPlan?.dateFrom ?? periodRange('week', new Date()).from)
  const [dateTo, setDateTo] = useState(() => editPlan?.dateTo ?? periodRange('week', new Date()).to)
  const [title, setTitle] = useState(editPlan?.title ?? '')
  const [symbol, setSymbol] = useState(editPlan?.symbol ?? '')
  const [narrative, setNarrative] = useState<PlanNarrative>(editPlan?.narrative ?? 'neutral')
  const [maxRisk, setMaxRisk] = useState(editPlan?.maxRiskPct != null ? String(editPlan.maxRiskPct) : '')
  const [maxTrades, setMaxTrades] = useState(editPlan?.maxTrades != null ? String(editPlan.maxTrades) : '')
  const [tickers, setTickers] = useState(getTickers)
  const [draftId] = useState(newPlanId)
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const pickPeriod = (value: PlanPeriod) => {
    setPeriod(value)
    const anchor = dateFrom ? parseIsoLocal(dateFrom) : new Date()
    const range = periodRange(value, Number.isNaN(anchor.getTime()) ? new Date() : anchor)
    setDateFrom(range.from)
    setDateTo(range.to)
  }
  const parseNum = (value: string): number | null => {
    if (!value.trim()) return null
    const number = parseFloat(value.replace(',', '.'))
    return Number.isFinite(number) && number > 0 ? number : null
  }
  const canSave = symbol !== '' && dateFrom !== '' && dateTo !== '' && dateFrom <= dateTo
  const save = () => {
    if (!canSave) return
    rememberTicker(symbol)
    onSave({
      id: editPlan?.id ?? draftId, createdAt: editPlan?.createdAt ?? Date.now(),
      period, dateFrom, dateTo, title: title.trim() || `${symbol} · ${t(`plans.period.${period}`)}`, symbol, narrative,
      context: editPlan?.context ?? '', tda: editPlan?.tda ?? [], updates: editPlan?.updates ?? [], setups: editPlan?.setups ?? [],
      maxRiskPct: parseNum(maxRisk), maxTrades: parseNum(maxTrades),
      // Rules and all analysis belong to the document, never to this parameter form.
      notes: editPlan?.notes ?? '', review: editPlan?.review ?? '',
    })
    onClose()
  }

  return <>
    <motion.div key="backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: .15 }} onClick={onClose} className="plan-parameters-backdrop" />
    <div className="plan-parameters-wrap"><motion.div key="modal" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="plan-parameters-heading" className="plan-document plan-parameters" data-reading-theme={theme} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} transition={{ duration: .15 }}>
      <header className="pm-header"><h2 id="plan-parameters-heading">{editPlan ? PLAN_EDITOR_COPY[lang].parameters : t('plans.form.newTitle')}</h2><button type="button" className="pm-close" onClick={onClose} aria-label={t('common.close')}><X size={20} /></button></header>
      <div className="pm-fields">
        <div className="pm-property"><span>{t('plans.form.asset')}</span><div className="pm-asset">{symbol && <TickerLogo symbol={symbol} size={24} />}<TickerPicker value={symbol} onChange={setSymbol} tickers={tickers} onRemove={value => { forgetTicker(value); setTickers(getTickers()); if (symbol === value) setSymbol('') }} /></div></div>
        <div className="pm-property"><label htmlFor="plan-parameter-title">{t('plans.form.title')}</label><input id="plan-parameter-title" value={title} onChange={event => setTitle(event.target.value)} placeholder={t('plans.form.titlePh')} /></div>
        <div className="pm-property"><label htmlFor="plan-parameter-narrative">{PUBLIC_PLAN_COPY[lang].narrative}</label><select id="plan-parameter-narrative" value={narrative} onChange={event => setNarrative(event.target.value as PlanNarrative)}>{NARRATIVES.map(value => <option key={value} value={value}>{t(`plans.narrative.${value}`)}</option>)}</select></div>
        <div className="pm-property"><label htmlFor="plan-parameter-period">{t('plans.form.period')}</label><select id="plan-parameter-period" value={period} onChange={event => pickPeriod(event.target.value as PlanPeriod)}>{PERIODS.map(value => <option key={value} value={value}>{t(`plans.period.${value}`)}</option>)}</select></div>
        <div className="pm-property"><span>{t('plans.form.from')}</span><DatePicker value={dateFrom} onChange={setDateFrom} locale={localeOf(lang)} /></div>
        <div className="pm-property"><span>{t('plans.form.to')}</span><DatePicker value={dateTo} onChange={setDateTo} locale={localeOf(lang)} /></div>
        <div className="pm-property"><span>{t('plans.form.maxRisk')}</span><NumberField ariaLabel={t('plans.form.maxRisk')} value={maxRisk} onChange={setMaxRisk} step={.5} min={0} suffix="%" placeholder="3" /></div>
        <div className="pm-property"><span>{t('plans.form.maxTrades')}</span><NumberField ariaLabel={t('plans.form.maxTrades')} value={maxTrades} onChange={setMaxTrades} step={1} min={0} placeholder="5" /></div>
      </div>
      <footer className="pm-footer"><button type="button" onClick={onClose}>{t('common.cancel')}</button><button type="button" className="pm-save" onClick={save} disabled={!canSave}>{editPlan ? t('plans.form.saveEdit') : t('plans.form.saveNew')}</button></footer>
    </motion.div></div>
  </>
}
