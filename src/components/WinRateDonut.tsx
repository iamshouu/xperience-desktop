import { useMemo } from 'react'
import { Cell, Pie, PieChart } from 'recharts'

interface Segment {
  value: number
  color: string
  id: string
}

export default function WinRateDonut({
  segments,
  size = 180,
  strokeWidth = 18,
}: {
  segments: Segment[]
  size?: number
  strokeWidth?: number
}) {
  const data = useMemo(() => segments.filter((s) => s.value > 0), [segments])
  const outerRadius = size / 2
  const innerRadius = outerRadius - strokeWidth

  return (
    <div
      className="winrate-donut [&_.recharts-surface]:overflow-visible"
      style={{ display: 'inline-block' }}
    >
      <PieChart width={size} height={size}>
        <Pie
          data={data}
          dataKey="value"
          nameKey="id"
          cx="50%"
          cy="50%"
          innerRadius={innerRadius}
          outerRadius={outerRadius}
          paddingAngle={4}
          cornerRadius={4}
          stroke="none"
          startAngle={90}
          endAngle={-270}
          isAnimationActive={false}
        >
          {data.map((s) => (
            <Cell
              key={s.id}
              fill={s.color}
              style={
                {
                  '--c': s.color,
                  '--c-soft': withAlpha(s.color, 0.35),
                } as React.CSSProperties
              }
            />
          ))}
        </Pie>
      </PieChart>
    </div>
  )
}

function withAlpha(hex: string, alpha: number): string {
  const m = hex.match(/^#?([0-9a-f]{6})$/i)
  if (!m) return `color-mix(in srgb, ${hex} ${Math.round(alpha * 100)}%, transparent)`
  const n = parseInt(m[1], 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`
}
