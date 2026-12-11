import { useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { formatMoney, type Currency } from '../lib/profile'
import { useT } from '../hooks/useT'
import WidgetEmpty from './WidgetEmpty'

export interface HourStat {
  hour: number
  pnl: number
  count: number
}

interface Props {
  data: HourStat[]
  currency?: Currency
}

export default function TradingHours({ data, currency = 'USD' }: Props) {
  const { t } = useT()
  const [mode, setMode] = useState<'best' | 'worst'>('best')

  const tradesWord = (n: number): string => {
    const mod100 = n % 100
    const mod10 = n % 10
    let form: 'one' | 'few' | 'many'
    if (mod100 >= 11 && mod100 <= 14) form = 'many'
    else if (mod10 === 1) form = 'one'
    else if (mod10 >= 2 && mod10 <= 4) form = 'few'
    else form = 'many'
    return t(`whrs.trades.${form}`)
  }

  const sorted = useMemo(() => {
    const arr = [...data]
    arr.sort((a, b) => (mode === 'best' ? b.pnl - a.pnl : a.pnl - b.pnl))
    return arr
  }, [data, mode])

  if (data.length === 0) {
    return <WidgetEmpty title={t('whrs.title')} hint={t('whrs.empty')} />
  }

  const featured = sorted[0]
  const rest = sorted.slice(1, 4)
  const tone = (v: number) =>
    v > 0 ? 'text-up' : v < 0 ? 'text-down' : 'text-ink-100'
  const sign = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '')
  const money = (v: number) =>
    formatMoney(Math.abs(Math.round(v)), currency, { compact: true })

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="liquid-glass flex h-full flex-col overflow-hidden rounded-2xl p-5"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-baseline gap-2.5">
          <span className="text-[13px] font-semibold tracking-[-0.01em] text-ink-50">
            {t('whrs.title')}
          </span>
        </div>
        <div className="xp-segmented flex shrink-0 rounded-lg border border-ink-500 bg-[rgb(var(--overlay)/0.05)] p-0.5">
          {(['best', 'worst'] as const).map((m) => (
            <button aria-pressed={mode === m}
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={[
                'rounded-md px-2.5 py-1 text-[10.5px] font-medium uppercase tracking-[0.06em] transition-colors',
                mode === m
                  ? 'bg-ink-50 text-ink-950'
                  : 'text-ink-100 hover:text-ink-50',
              ].join(' ')}
            >
              {m === 'best' ? t('whrs.best') : t('whrs.worst')}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5">
        <span
          className="font-mono leading-none tracking-[-0.02em] text-ink-50"
          style={{ fontSize: 26, fontWeight: 600 }}
        >
          {fmtRange(featured.hour)}
        </span>
        <div className="mt-3 flex items-end justify-between gap-3">
          <span className="text-[11px] uppercase tracking-[0.16em] text-ink-100">
            {mode === 'best' ? t('whrs.bestWindow') : t('whrs.worstWindow')} ·{' '}
            <span className="text-ink-50">
              {featured.count} {tradesWord(featured.count)}
            </span>
          </span>
          <span
            className={`font-mono leading-none tabular-nums ${tone(featured.pnl)}`}
            style={{ fontSize: 22, fontWeight: 600, letterSpacing: '-0.01em' }}
          >
            {sign(featured.pnl)}
            {money(featured.pnl)}
          </span>
        </div>
      </div>

      {rest.length > 0 && (
        <div className="mt-5 flex flex-col gap-2 border-t border-ink-500 pt-4">
          {rest.map((h) => (
            <div
              key={h.hour}
              className="flex items-baseline justify-between gap-3"
            >
              <span className="font-mono text-[12px] tabular-nums text-ink-100">
                {fmtRange(h.hour)}
                <span className="ml-2 font-sans text-[10.5px] text-ink-50">
                  {h.count} {tradesWord(h.count)}
                </span>
              </span>
              <span
                className={`font-mono text-[12.5px] font-semibold tabular-nums ${tone(h.pnl)}`}
              >
                {sign(h.pnl)}
                {money(h.pnl)}
              </span>
            </div>
          ))}
        </div>
      )}
    </motion.div>
  )
}


function fmtRange(h: number): string {
  return `${String(h).padStart(2, '0')}:00–${String((h + 1) % 24).padStart(2, '0')}:00`
}
