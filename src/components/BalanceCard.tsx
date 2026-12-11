import { useMemo } from 'react'
import { motion } from 'motion/react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { Currency } from '../lib/profile'
import { formatMoney } from '../lib/profile'
import { useT } from '../hooks/useT'

interface Props {
  currentBalance: number
  currency: Currency
  history?: { balance: number; date?: string }[]
  monthPnl?: number | null
}

interface BalanceTrendPoint {
  index: number
  balance: number
  date?: string
}

function localeFor(lang: string) {
  return lang === 'ru' ? 'ru-RU' : lang === 'uk' ? 'uk-UA' : 'en-US'
}

function signedMoney(amount: number, currency: Currency) {
  const sign = amount > 0 ? '+' : amount < 0 ? '−' : ''
  return `${sign}${formatMoney(Math.abs(amount), currency)}`
}

function axisMoney(value: number, currency: Currency) {
  const symbol = currency === 'EUR' ? '€' : currency === 'RUB' ? '₽' : '$'
  const abs = Math.abs(value)
  if (abs >= 1_000_000) return `${symbol}${(abs / 1_000_000).toFixed(1)}M`
  if (abs >= 1_000) return `${symbol}${Math.round(abs / 1_000)}K`
  return `${symbol}${Math.round(abs)}`
}

export default function BalanceCard({ currentBalance, currency, history = [], monthPnl }: Props) {
  const { t, lang } = useT()

  const chartData = useMemo<BalanceTrendPoint[]>(() => {
    if (history.length > 1) return history.map((point, index) => ({ index, ...point }))
    return [
      { index: 0, balance: currentBalance },
      { index: 1, balance: currentBalance },
    ]
  }, [currentBalance, history])

  const stats = useMemo(() => {
    const openingBalance = chartData[0]?.balance ?? currentBalance
    const periodPnl = monthPnl ?? currentBalance - openingBalance
    const periodPct = openingBalance > 0 ? (periodPnl / openingBalance) * 100 : 0
    const values = chartData.map((point) => point.balance)
    const min = Math.min(...values)
    const max = Math.max(...values)
    const range = Math.max(1, max - min)
    return {
      periodPnl,
      periodPct,
      yDomain: [Math.floor(min - range * 0.18), Math.ceil(max + range * 0.18)] as [number, number],
    }
  }, [chartData, currentBalance, monthPnl])

  const direction = stats.periodPnl > 0 ? 'up' : stats.periodPnl < 0 ? 'down' : 'flat'
  const sentence = direction === 'up'
    ? t('wbal.balanceIncreased')
    : direction === 'down'
      ? t('wbal.balanceDecreased')
      : t('wbal.balanceUnchanged')

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
      className="liquid-glass flex h-full min-h-0 flex-col overflow-hidden rounded-2xl px-5 pb-4 pt-4"
    >
      <div className="text-[13px] font-semibold tracking-[-0.01em] text-ink-50">
        {t('wbal.totalAccountBalance')}
      </div>

      <div className="mt-3 flex items-baseline gap-2">
        <div className="font-mono text-[25px] font-medium leading-none tracking-[-0.04em] text-ink-50 tabular-nums">
          {formatMoney(currentBalance, currency)}
        </div>
        {direction !== 'flat' && (
          <span className={['font-mono text-[10px] font-medium tabular-nums', direction === 'up' ? 'text-up' : 'text-down'].join(' ')}>
            {stats.periodPct > 0 ? '+' : '−'}{Math.abs(stats.periodPct).toFixed(2)}%
          </span>
        )}
      </div>

      <p className="mt-3 max-w-[245px] text-[11px] leading-[1.5] text-ink-100">
        {direction === 'flat'
          ? sentence
          : <>{sentence} <span className={direction === 'up' ? 'font-mono font-medium text-up' : 'font-mono font-medium text-down'}>{signedMoney(stats.periodPnl, currency)}</span>.</>}
      </p>

      <motion.div
        initial={{ opacity: 0, clipPath: 'inset(0 100% 0 0)' }}
        animate={{ opacity: 1, clipPath: 'inset(0 0 0 0)' }}
        transition={{ duration: 0.7, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
        className="mt-auto min-h-[118px] flex-1 pt-4"
      >
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <LineChart data={chartData} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="rgb(var(--overlay)/0.055)" strokeDasharray="2 5" />
            <XAxis
              dataKey="index"
              axisLine={false}
              tickLine={false}
              tick={{ fill: 'var(--color-ink-200)', fontSize: 9.5, fontFamily: 'var(--font-sans)', fontWeight: 500 }}
              tickMargin={9}
              interval="preserveStartEnd"
              minTickGap={46}
              tickFormatter={(value: number) => {
                const dateValue = chartData[value]?.date
                if (!dateValue) return ''
                const date = new Date(dateValue)
                return Number.isNaN(date.getTime())
                  ? ''
                  : new Intl.DateTimeFormat(localeFor(lang), { month: 'short' }).format(date)
              }}
            />
            <YAxis
              orientation="right"
              axisLine={false}
              tickLine={false}
              width={38}
              domain={stats.yDomain}
              tickCount={3}
              tick={{ fill: 'var(--color-ink-200)', fontSize: 9.5, fontFamily: 'var(--font-sans)', fontWeight: 500 }}
              tickFormatter={(value: number) => axisMoney(value, currency)}
            />
            <Line
              type="monotone"
              dataKey="balance"
              stroke="var(--color-accent-bright)"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              dot={false}
              activeDot={{ r: 3.5, fill: 'var(--color-accent-bright)', stroke: 'var(--color-popover)', strokeWidth: 2 }}
              isAnimationActive={false}
            />
            <Tooltip
              cursor={{ stroke: 'rgb(var(--overlay)/0.3)', strokeDasharray: '3 4', strokeWidth: 1 }}
              content={<CompactBalanceTooltip currency={currency} />}
              wrapperStyle={{ outline: 'none' }}
            />
          </LineChart>
        </ResponsiveContainer>
      </motion.div>
    </motion.div>
  )
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function CompactBalanceTooltip({ active, payload, currency }: any) {
  const { lang } = useT()
  if (!active || !payload?.length) return null
  const point = payload[0].payload as BalanceTrendPoint
  const date = point.date ? new Date(point.date) : null
  return (
    <div className="rounded-lg border border-[rgb(var(--overlay)/0.12)] bg-[var(--color-popover)] px-2.5 py-2 shadow-[0_14px_34px_-20px_rgba(0,0,0,0.72)]">
      {date && !Number.isNaN(date.getTime()) && (
        <div className="mb-1 text-[9px] font-medium uppercase tracking-[0.1em] text-ink-200">
          {new Intl.DateTimeFormat(localeFor(lang), { day: 'numeric', month: 'short' }).format(date)}
        </div>
      )}
      <div className="font-mono text-[12px] font-medium text-ink-50 tabular-nums">
        {formatMoney(point.balance, currency)}
      </div>
    </div>
  )
}
