
export interface RiskDataPoint {
  tradeId: string
  risk: number
  date: string
}

export interface RiskPerTradeChartProps {
  data: RiskDataPoint[]
  maxRisk?: number
}

export interface RiskStats {
  avgRisk: number
  peakRisk: number
  minRisk: number
  stdev: number
  overLimitCount: number
}
