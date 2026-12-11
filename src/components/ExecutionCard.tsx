import type { CSSProperties } from 'react'
import { motion } from 'motion/react'
import { Bar, BarChart, Cell, LabelList, ResponsiveContainer, XAxis, YAxis } from 'recharts'
import { realizedR, type ComputedTrade } from '../lib/trades'
import { useT } from '../hooks/useT'
import MetricInfoModal from './MetricInfoModal'
import WidgetEmpty from './WidgetEmpty'

const UP = 'var(--color-up)'
const DOWN = 'var(--color-down)'

interface Props {
  trades: ComputedTrade[]
}

function effTier(e: number): { key: string; color: string } {
  if (e >= 0.55) return { key: 'wexec.tierStrong', color: 'var(--tier-strong)' }
  if (e >= 0.4) return { key: 'wexec.tierSolid', color: 'var(--tier-solid)' }
  if (e >= 0.25) return { key: 'wexec.tierThin', color: 'var(--tier-ok)' }
  return { key: 'wexec.tierLow', color: 'var(--tier-risky)' }
}

export default function ExecutionCard({ trades }: Props) {
  const { t } = useT()

  const closed = trades.filter((tr) => tr.status === 'closed')
  const computed = closed.filter((tr) => tr.mfe != null && tr.mae != null)

  if (computed.length === 0) {
    return <WidgetEmpty title={t('wexec.title')} info={<ExecInfo t={t} />} />
  }

  const avgMfe = computed.reduce((a, tr) => a + (tr.mfe ?? 0), 0) / computed.length
  const avgMae = computed.reduce((a, tr) => a + (tr.mae ?? 0), 0) / computed.length
  const withMfe = computed.filter((tr) => (tr.mfe ?? 0) > 0)
  const sumR = withMfe.reduce((a, tr) => a + realizedR(tr), 0)
  const sumMfe = withMfe.reduce((a, tr) => a + (tr.mfe ?? 0), 0)
  const eff = sumMfe > 0 ? Math.max(0, Math.min(1, sumR / sumMfe)) : null
  const tier = eff != null ? effTier(eff) : { key: '', color: 'var(--color-ink-200)' }
  const effStr = eff != null ? `${Math.round(eff * 100)}%` : '—'
  const max = Math.max(avgMfe, avgMae, 0.1)
  const data = [
    { name: t('wexec.mfe'), value: avgMfe, tone: 'up' as const },
    { name: t('wexec.mae'), value: avgMae, tone: 'down' as const },
  ]

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="liquid-glass flex h-full flex-col overflow-hidden rounded-2xl p-5"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[13px] font-semibold tracking-[-0.01em] text-ink-50">{t('wexec.title')}</span>
        <ExecInfo t={t} />
      </div>

      <div className="mt-3 flex items-baseline gap-2.5">
        <span className="font-mono leading-none tabular-nums" style={{ fontSize: 34, fontWeight: 600, letterSpacing: '-0.02em', color: tier.color }}>
          {effStr}
        </span>
        {tier.key && (
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color: tier.color }}>{t(tier.key)}</span>
        )}
      </div>
      <div className="mt-1.5 text-[12px] text-ink-100">{t('wexec.captureLine')}</div>

      <div className="glow-bars mt-4 [&_.recharts-surface]:overflow-visible" style={{ height: 100 }}>
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <BarChart layout="vertical" data={data} margin={{ top: 0, right: 14, bottom: 0, left: 0 }} barCategoryGap={16}>
            <XAxis type="number" hide domain={[0, max * 1.7]} />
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
              <LabelList dataKey="value" content={(p: any) => <RLabel {...p} />} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-auto border-t border-ink-500 pt-3 text-center font-mono text-[10.5px] text-ink-100">
        {t('wexec.coverage', { n: computed.length, total: closed.length })}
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
function RLabel(props: any) {
  const { x, y, width, height, value, index } = props
  const isMae = index === 1
  return (
    <text
      x={x + width + 7}
      y={y + height / 2}
      dy={4}
      fontSize={10.5}
      fontWeight={600}
      style={{ fontFamily: "'JetBrains Mono', monospace" }}
      fill={isMae ? DOWN : UP}
    >
      {`${isMae ? '−' : '+'}${Math.abs(value).toFixed(2)}R`}
    </text>
  )
}


// eslint-disable-next-line @typescript-eslint/no-explicit-any
function ExecInfo({ t }: { t: any }) {
  return (
    <MetricInfoModal
      title={t('wexec.title')}
      sections={[
        { heading: t('minfo.whatIs'), body: t('wexec.whatIs') },
        { heading: t('minfo.why'), body: t('wexec.why') },
        { heading: t('minfo.howRead'), body: t('wexec.howRead') },
      ]}
    />
  )
}
