import type { CSSProperties } from 'react'
import { motion } from 'motion/react'
import { Bar, BarChart, Cell, LabelList, ResponsiveContainer, XAxis, YAxis } from 'recharts'
import { useT } from '../hooks/useT'
import { formatMoney, type Currency } from '../lib/profile'
import MetricInfoModal from './MetricInfoModal'
import WidgetEmpty from './WidgetEmpty'

interface Props {
  grossWin: number
  grossLoss: number
  currency: Currency
  chartInitialDimension?: { width: number; height: number }
}

const UP = 'var(--color-up)'
const DOWN = 'var(--color-down)'

function tierFor(pf: number): { key: string; color: string } {
  if (pf === Infinity || pf >= 2) return { key: 'wpf.tierStrong', color: 'var(--tier-strong)' }
  if (pf >= 1.5) return { key: 'wpf.tierSolid', color: 'var(--tier-solid)' }
  if (pf >= 1) return { key: 'wpf.tierThin', color: 'var(--tier-ok)' }
  return { key: 'wpf.tierLosing', color: 'var(--tier-risky)' }
}

export default function ProfitFactorCard({
  grossWin,
  grossLoss,
  currency,
  chartInitialDimension,
}: Props) {
  const { t } = useT()
  const hasData = grossWin > 0 || grossLoss > 0
  const pf = grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? Infinity : 0

  if (!hasData) {
    return <WidgetEmpty title={t('wpf.title')} hint={t('wpf.empty')} />
  }

  const tier = tierFor(pf)
  const pfStr = pf === Infinity ? '∞' : pf.toFixed(2)
  const max = Math.max(grossWin, grossLoss, 1)
  const data = [
    { name: t('wpf.grossProfit'), value: grossWin, tone: 'up' as const },
    { name: t('wpf.grossLoss'), value: grossLoss, tone: 'down' as const },
  ]

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="liquid-glass flex h-full flex-col overflow-hidden rounded-2xl p-5"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[13px] font-semibold tracking-[-0.01em] text-ink-50">{t('wpf.title')}</span>
        <MetricInfoModal
          title={t('wpf.title')}
          sections={[
            { heading: t('minfo.whatIs'), body: t('wpf.whatIs') },
            { heading: t('minfo.why'), body: t('wpf.why') },
            { heading: t('minfo.howRead'), body: t('wpf.howRead') },
          ]}
        />
      </div>

      <div className="mt-3 flex items-baseline gap-2.5">
        <span
          className="font-mono leading-none tabular-nums"
          style={{ fontSize: 34, fontWeight: 600, letterSpacing: '-0.02em', color: tier.color }}
        >
          {pfStr}
        </span>
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color: tier.color }}>
          {t(tier.key)}
        </span>
      </div>
      <div className="mt-1.5 text-[12px] text-ink-100">{t('wpf.ratio', { v: pfStr })}</div>

      <div className="glow-bars mt-4 [&_.recharts-surface]:overflow-visible" style={{ height: 100 }}>
        <ResponsiveContainer
          width="100%"
          height="100%"
          minWidth={0}
          initialDimension={chartInitialDimension}
        >
          <BarChart layout="vertical" data={data} margin={{ top: 0, right: 14, bottom: 0, left: 0 }} barCategoryGap={16}>
            <XAxis type="number" hide domain={[0, max * 1.75]} />
            <YAxis type="category" dataKey="name" width={58} axisLine={false} tickLine={false} tick={<NameTick />} />
            <Bar dataKey="value" radius={[5, 5, 5, 5]} isAnimationActive={false}>
              {data.map((d, i) => {
                const color = d.tone === 'up' ? UP : DOWN
                return (
                  <Cell
                    key={i}
                    fill={color}
                    stroke="none"
                    style={{ '--glow': color, cursor: 'pointer' } as CSSProperties}
                  />
                )
              })}
              {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
              <LabelList dataKey="value" content={(p: any) => <MoneyLabel {...p} currency={currency} />} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </motion.div>
  )
}


// eslint-disable-next-line @typescript-eslint/no-explicit-any
function NameTick(props: any) {
  const { x, y, payload } = props
  return (
    <text x={x} y={y} dy={4} textAnchor="end" fontSize={10.5} fontWeight={500} fill="var(--color-ink-200)">
      {payload.value}
    </text>
  )
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function MoneyLabel(props: any) {
  const { x, y, width, height, value, index, currency } = props
  const isLoss = index === 1
  return (
    <text
      x={x + width + 7}
      y={y + height / 2}
      dy={4}
      fontSize={10.5}
      fontWeight={600}
      style={{ fontFamily: "'JetBrains Mono', monospace" }}
      fill={isLoss ? DOWN : UP}
    >
      {`${isLoss ? '−' : '+'}${formatMoney(Math.round(Math.abs(value)), currency)}`}
    </text>
  )
}
