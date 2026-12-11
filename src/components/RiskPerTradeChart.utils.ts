import type { RiskDataPoint, RiskStats } from './RiskPerTradeChart.types'

export const COLORS = {
  within: '#737373',
  over: '#ff4d4d',
  limit: 'var(--color-ink-50)',
} as const

export function calculateStats(
  data: RiskDataPoint[],
  maxRisk: number,
): RiskStats {
  if (data.length === 0) {
    return { avgRisk: 0, peakRisk: 0, minRisk: 0, stdev: 0, overLimitCount: 0 }
  }
  const risks = data.map((d) => d.risk)
  const avgRisk = risks.reduce((a, b) => a + b, 0) / risks.length
  const peakRisk = Math.max(...risks)
  const minRisk = Math.min(...risks)
  const variance =
    risks.reduce((a, b) => a + (b - avgRisk) ** 2, 0) / risks.length
  const stdev = Math.sqrt(variance)
  const overLimitCount = risks.filter((r) => r > maxRisk).length
  return { avgRisk, peakRisk, minRisk, stdev, overLimitCount }
}
