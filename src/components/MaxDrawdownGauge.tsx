import { useEffect, useMemo, useRef, useState } from 'react'
import { Cell, Pie, PieChart } from 'recharts'
import { useT } from '../hooks/useT'
import WidgetEmpty from './WidgetEmpty'

const GREEN = 'var(--color-up)'
const AMBER = 'var(--color-be)'
const RED = 'var(--color-down)'
const NEEDLE = 'var(--color-ink-50)'

const ZONES = [
  { name: 'green', value: 5, color: GREEN, label: 'low', mid: 165 },
  { name: 'amber', value: 10, color: AMBER, label: 'moderate', mid: 120 },
  { name: 'red', value: 15, color: RED, label: 'severe', mid: 45 },
] as const
const SCALE_MAX = ZONES.reduce((s, z) => s + z.value, 0)

const RADIAN = Math.PI / 180
const MAX_W = 300

interface Props {
  maxDD: number
  hasTrades?: boolean
}

export default function MaxDrawdownGauge({ maxDD, hasTrades = true }: Props) {
  const { t } = useT()
  const ref = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(0)
  const [hovered, setHovered] = useState<string | null>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver((entries) => {
      setW(entries[0].contentRect.width)
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const W = Math.min(w || 0, MAX_W)
  const oR = W * 0.32
  const iR = W * 0.195
  const cx = W / 2
  const cy = 30 + 0.866 * oR
  const svgH = cy + 12

  const chart = useMemo(() => {
    if (W <= 0) return null
    return (
      <PieChart
        width={W}
        height={svgH}
        margin={{ top: 0, right: 0, bottom: 0, left: 0 }}
      >
        <Pie
          data={ZONES}
          dataKey="value"
          cx={cx}
          cy={cy}
          startAngle={180}
          endAngle={0}
          innerRadius={iR}
          outerRadius={oR}
          stroke="none"
          isAnimationActive={false}
          onMouseEnter={(_, i) => setHovered(ZONES[i].name)}
        >
          {ZONES.map((z) => (
            <Cell
              key={z.name}
              className={`dd-gauge__sector dd-gauge__sector--${z.name}`}
              fill={z.color}
              style={{ cursor: 'pointer' }}
            />
          ))}
        </Pie>
      </PieChart>
    )
  }, [W, svgH, cx, cy, iR, oR])

  const value = Math.max(0, Math.min(maxDD, SCALE_MAX))
  const ang = 180 * (1 - value / SCALE_MAX)
  const len = (iR + 2 * oR) / 3
  const nSin = Math.sin(-RADIAN * ang)
  const nCos = Math.cos(-RADIAN * ang)
  const pr = Math.max(3, W * 0.016)
  const xba = cx + pr * nSin
  const yba = cy - pr * nCos
  const xbb = cx - pr * nSin
  const ybb = cy + pr * nCos
  const xp = cx + len * nCos
  const yp = cy + len * nSin

  const curColor = maxDD >= 15 ? RED : maxDD >= 5 ? AMBER : GREEN
  const verdict = maxDD >= 15 ? 'severe' : maxDD >= 5 ? 'moderate' : 'low'

  if (!hasTrades) {
    return <WidgetEmpty title={t('wmdd.title')} hint={t('wmdd.empty')} />
  }

  return (
    <div className="liquid-glass rounded-2xl flex flex-col overflow-hidden p-5">
      <div className="flex items-baseline gap-2.5">
        <span className="text-[13px] font-semibold tracking-[-0.01em] text-ink-50">
          {t('wmdd.title')}
        </span>
      </div>

      <div ref={ref} className="mt-2 w-full">
        {W > 0 && (
          <div
            className="dd-gauge relative mx-auto"
            data-hover={hovered ?? undefined}
            onMouseLeave={() => setHovered(null)}
            style={{ width: W, height: svgH }}
          >
            {chart}
            <svg
              width={W}
              height={svgH}
              className="pointer-events-none absolute inset-0"
            >
              {ZONES.map((z) => {
                const rad = z.mid * RADIAN
                const cosA = Math.cos(rad)
                const sinA = Math.sin(rad)
                const px = cx + oR * cosA
                const py = cy - oR * sinA
                const lead = 13
                const lxp = cx + (oR + lead) * cosA
                const lyp = cy - (oR + lead) * sinA
                const anchor =
                  cosA < -0.15 ? 'end' : cosA > 0.15 ? 'start' : 'middle'
                const tx = lxp + (anchor === 'end' ? -3 : anchor === 'start' ? 3 : 0)
                const dim = hovered && hovered !== z.name
                return (
                  <g
                    key={z.name}
                    style={{ opacity: dim ? 0.3 : 1, transition: 'opacity 0.25s ease' }}
                  >
                    <line
                      x1={px}
                      y1={py}
                      x2={lxp}
                      y2={lyp}
                      stroke={z.color}
                      strokeWidth={1}
                      strokeOpacity={0.55}
                    />
                    <circle cx={px} cy={py} r={2} fill={z.color} />
                    <text
                      x={tx}
                      y={lyp}
                      textAnchor={anchor}
                      dominantBaseline="middle"
                      style={{
                        fill: z.color,
                        fontSize: 10,
                        fontWeight: 600,
                        letterSpacing: '0.02em',
                      }}
                    >
                      {t(`wmdd.zone_${z.label}`)}
                    </text>
                  </g>
                )
              })}
              <path d={`M${xba} ${yba} L${xbb} ${ybb} L${xp} ${yp} Z`} fill={NEEDLE} />
              <circle cx={cx} cy={cy} r={pr} fill={NEEDLE} />
            </svg>
          </div>
        )}
      </div>

      <div className="mt-1.5 flex flex-col items-center">
        <span
          className="font-mono leading-none tracking-[-0.02em]"
          style={{ fontSize: 25, fontWeight: 600, color: curColor }}
        >
          {maxDD.toFixed(1)}
          <span className="ml-0.5" style={{ fontSize: 14, fontWeight: 600 }}>
            %
          </span>
        </span>
        <span
          className="mt-1.5 text-[10.5px] font-semibold uppercase tracking-[0.16em]"
          style={{ color: curColor }}
        >
          {t(`wmdd.zone_${verdict}`)}
        </span>
      </div>
    </div>
  )
}
