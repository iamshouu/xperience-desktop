import type { Currency } from './profile'

export type AssetClass = 'forex' | 'metals' | 'indices' | 'crypto' | 'stocks'

export interface AssetClassMeta {
  id: AssetClass
  label: string
  lotLabel: string
  pointLabel: string
  usesLots: boolean
  defaultLeverage: number
}

export const ASSET_CLASSES: AssetClassMeta[] = [
  { id: 'forex',   label: 'Forex',   lotLabel: 'lots',   pointLabel: 'pts',   usesLots: true,  defaultLeverage: 100 },
  { id: 'metals',  label: 'Metals',  lotLabel: 'lots',   pointLabel: 'pts',   usesLots: true,  defaultLeverage: 100 },
  { id: 'indices', label: 'Indices', lotLabel: 'lots',   pointLabel: 'pts',   usesLots: true,  defaultLeverage: 50  },
  { id: 'crypto',  label: 'Crypto',  lotLabel: 'coins',  pointLabel: 'pts',   usesLots: false, defaultLeverage: 10  },
  { id: 'stocks',  label: 'Stocks',  lotLabel: 'shares', pointLabel: 'cents', usesLots: false, defaultLeverage: 5   },
]

export function assetClassMeta(id: AssetClass): AssetClassMeta {
  return ASSET_CLASSES.find((c) => c.id === id) ?? ASSET_CLASSES[0]
}

export interface InstrumentPreset {
  symbol: string
  name: string
  assetClass: AssetClass
  contractSize: number
  pipSize: number
  quoteCurrency: string
  defaultPrice: number
  digits: number
}

export const PRESETS: InstrumentPreset[] = [
  { symbol: 'EUR/USD', name: 'Евро / Доллар',        assetClass: 'forex', contractSize: 100000, pipSize: 0.0001, quoteCurrency: 'USD', defaultPrice: 1.085,  digits: 5 },
  { symbol: 'GBP/USD', name: 'Фунт / Доллар',        assetClass: 'forex', contractSize: 100000, pipSize: 0.0001, quoteCurrency: 'USD', defaultPrice: 1.27,   digits: 5 },
  { symbol: 'USD/JPY', name: 'Доллар / Иена',        assetClass: 'forex', contractSize: 100000, pipSize: 0.01,   quoteCurrency: 'JPY', defaultPrice: 150.0,  digits: 3 },
  { symbol: 'AUD/USD', name: 'Австр. доллар / USD',  assetClass: 'forex', contractSize: 100000, pipSize: 0.0001, quoteCurrency: 'USD', defaultPrice: 0.66,   digits: 5 },
  { symbol: 'USD/CAD', name: 'Доллар / Кан. доллар', assetClass: 'forex', contractSize: 100000, pipSize: 0.0001, quoteCurrency: 'CAD', defaultPrice: 1.36,   digits: 5 },
  { symbol: 'USD/CHF', name: 'Доллар / Франк',       assetClass: 'forex', contractSize: 100000, pipSize: 0.0001, quoteCurrency: 'CHF', defaultPrice: 0.88,   digits: 5 },
  { symbol: 'EUR/JPY', name: 'Евро / Иена',          assetClass: 'forex', contractSize: 100000, pipSize: 0.01,   quoteCurrency: 'JPY', defaultPrice: 162.0,  digits: 3 },
  { symbol: 'GBP/JPY', name: 'Фунт / Иена',          assetClass: 'forex', contractSize: 100000, pipSize: 0.01,   quoteCurrency: 'JPY', defaultPrice: 190.0,  digits: 3 },

  { symbol: 'XAU/USD', name: 'Золото',  assetClass: 'metals', contractSize: 100,  pipSize: 0.01, quoteCurrency: 'USD', defaultPrice: 2350.0, digits: 2 },
  { symbol: 'XAG/USD', name: 'Серебро', assetClass: 'metals', contractSize: 5000, pipSize: 0.01, quoteCurrency: 'USD', defaultPrice: 28.0,   digits: 3 },

  { symbol: 'US30',   name: 'Dow Jones 30',   assetClass: 'indices', contractSize: 1, pipSize: 1, quoteCurrency: 'USD', defaultPrice: 38500, digits: 1 },
  { symbol: 'NAS100', name: 'Nasdaq 100',     assetClass: 'indices', contractSize: 1, pipSize: 1, quoteCurrency: 'USD', defaultPrice: 18200, digits: 1 },
  { symbol: 'SPX500', name: 'S&P 500',        assetClass: 'indices', contractSize: 1, pipSize: 1, quoteCurrency: 'USD', defaultPrice: 5250,  digits: 1 },
  { symbol: 'GER40',  name: 'DAX 40',         assetClass: 'indices', contractSize: 1, pipSize: 1, quoteCurrency: 'EUR', defaultPrice: 18000, digits: 1 },
  { symbol: 'UK100',  name: 'FTSE 100',       assetClass: 'indices', contractSize: 1, pipSize: 1, quoteCurrency: 'GBP', defaultPrice: 8100,  digits: 1 },
  { symbol: 'JP225',  name: 'Nikkei 225',     assetClass: 'indices', contractSize: 1, pipSize: 1, quoteCurrency: 'JPY', defaultPrice: 39000, digits: 1 },

  { symbol: 'BTC/USDT', name: 'Bitcoin',  assetClass: 'crypto', contractSize: 1, pipSize: 1,    quoteCurrency: 'USDT', defaultPrice: 65000, digits: 2 },
  { symbol: 'ETH/USDT', name: 'Ethereum', assetClass: 'crypto', contractSize: 1, pipSize: 0.1,  quoteCurrency: 'USDT', defaultPrice: 3400,  digits: 2 },
  { symbol: 'SOL/USDT', name: 'Solana',   assetClass: 'crypto', contractSize: 1, pipSize: 0.01, quoteCurrency: 'USDT', defaultPrice: 150,   digits: 3 },
  { symbol: 'XRP/USDT', name: 'XRP',      assetClass: 'crypto', contractSize: 1, pipSize: 0.0001, quoteCurrency: 'USDT', defaultPrice: 0.52, digits: 4 },

  { symbol: 'AAPL', name: 'Apple',    assetClass: 'stocks', contractSize: 1, pipSize: 0.01, quoteCurrency: 'USD', defaultPrice: 190, digits: 2 },
  { symbol: 'TSLA', name: 'Tesla',    assetClass: 'stocks', contractSize: 1, pipSize: 0.01, quoteCurrency: 'USD', defaultPrice: 250, digits: 2 },
  { symbol: 'NVDA', name: 'Nvidia',   assetClass: 'stocks', contractSize: 1, pipSize: 0.01, quoteCurrency: 'USD', defaultPrice: 900, digits: 2 },
  { symbol: 'MSFT', name: 'Microsoft',assetClass: 'stocks', contractSize: 1, pipSize: 0.01, quoteCurrency: 'USD', defaultPrice: 420, digits: 2 },
]

export function presetsFor(assetClass: AssetClass): InstrumentPreset[] {
  return PRESETS.filter((p) => p.assetClass === assetClass)
}

export function unitLabel(assetClass: AssetClass, symbol: string): string {
  if (assetClass === 'crypto') {
    const base = symbol.split(/[/-]/)[0]?.trim()
    return base || 'coins'
  }
  return assetClassMeta(assetClass).lotLabel
}

function sameCurrency(quote: string, account: Currency): boolean {
  const norm = (c: string) => (c === 'USDT' ? 'USD' : c)
  return norm(quote) === norm(account)
}

export function needsConversion(quoteCurrency: string, account: Currency): boolean {
  return !sameCurrency(quoteCurrency, account)
}

export interface CalcInput {
  balance: number
  riskMode: 'percent' | 'money'
  riskValue: number
  sizeMode?: 'risk' | 'size'
  fixedLots?: number
  side: 'long' | 'short'
  entry: number
  stop: number
  takeProfit: number | null
  contractSize: number
  pipSize: number
  leverage: number
  quoteToAccountRate: number
}

export interface CalcResult {
  valid: boolean
  reason: 'risk' | 'stop' | 'contract' | null
  riskMoney: number
  riskPctOfAccount: number
  stopDistance: number
  stopDistancePoints: number
  pointValuePosition: number
  riskPerLot: number
  sizeLots: number
  sizeUnits: number
  notional: number
  requiredMargin: number
  rewardDistance: number | null
  potentialProfit: number | null
  rr: number | null
}

export function computePosition(i: CalcInput): CalcResult {
  const rate = i.quoteToAccountRate > 0 ? i.quoteToAccountRate : 1
  const sizeMode = i.sizeMode ?? 'risk'
  const stopDistance = Math.abs(i.entry - i.stop)
  const stopDistancePoints = i.pipSize > 0 ? stopDistance / i.pipSize : 0
  const riskPerLot = stopDistance * i.contractSize * rate
  const pointValuePerLot = i.pipSize * i.contractSize * rate

  const fixedLots = i.fixedLots ?? 0
  const riskMoney =
    sizeMode === 'size'
      ? fixedLots * riskPerLot
      : i.riskMode === 'percent'
        ? (i.balance * i.riskValue) / 100
        : i.riskValue

  let reason: CalcResult['reason'] = null
  if (riskMoney <= 0) reason = 'risk'
  else if (i.contractSize <= 0) reason = 'contract'
  else if (stopDistance <= 0 || i.entry <= 0) reason = 'stop'
  const valid = reason === null

  const sizeLots = valid ? (sizeMode === 'size' ? fixedLots : riskMoney / riskPerLot) : 0
  const sizeUnits = sizeLots * i.contractSize
  const notional = sizeUnits * i.entry * rate
  const requiredMargin = i.leverage > 0 ? notional / i.leverage : notional
  const pointValuePosition = pointValuePerLot * sizeLots
  const riskPctOfAccount = i.balance > 0 ? (riskMoney / i.balance) * 100 : 0

  let rewardDistance: number | null = null
  let potentialProfit: number | null = null
  let rr: number | null = null
  if (valid && i.takeProfit != null && i.takeProfit > 0) {
    const correctSide = i.side === 'long' ? i.takeProfit > i.entry : i.takeProfit < i.entry
    if (correctSide) {
      rewardDistance = Math.abs(i.takeProfit - i.entry)
      potentialProfit = rewardDistance * i.contractSize * sizeLots * rate
      rr = stopDistance > 0 ? rewardDistance / stopDistance : null
    }
  }

  return {
    valid,
    reason,
    riskMoney,
    riskPctOfAccount,
    stopDistance,
    stopDistancePoints,
    pointValuePosition,
    riskPerLot,
    sizeLots,
    sizeUnits,
    notional,
    requiredMargin,
    rewardDistance,
    potentialProfit,
    rr,
  }
}

export interface SymbolSpecs {
  contractSize: number
  pipSize: number
  quoteCurrency: string
  digits: number
  defaultPrice: number
}

export function specsForSymbol(symbol: string, assetClass: AssetClass): SymbolSpecs {
  const sym = symbol.trim().toUpperCase()
  const preset = PRESETS.find((pp) => pp.symbol.toUpperCase() === sym)
  if (preset) {
    return { contractSize: preset.contractSize, pipSize: preset.pipSize, quoteCurrency: preset.quoteCurrency, digits: preset.digits, defaultPrice: preset.defaultPrice }
  }
  let quote = (sym.split(/[/\-_]/)[1] || '').trim()
  if (!quote && assetClass === 'forex' && /^[A-Z]{6}$/.test(sym)) quote = sym.slice(3)
  switch (assetClass) {
    case 'forex': {
      const jpy = quote === 'JPY'
      return { contractSize: 100000, pipSize: jpy ? 0.01 : 0.0001, quoteCurrency: quote || 'USD', digits: jpy ? 3 : 5, defaultPrice: jpy ? 150 : 1 }
    }
    case 'metals':
      return { contractSize: 100, pipSize: 0.01, quoteCurrency: quote || 'USD', digits: 2, defaultPrice: 1000 }
    case 'indices':
      return { contractSize: 1, pipSize: 1, quoteCurrency: quote || 'USD', digits: 1, defaultPrice: 10000 }
    case 'crypto':
      return { contractSize: 1, pipSize: 0.01, quoteCurrency: quote || 'USDT', digits: 2, defaultPrice: 100 }
    case 'stocks':
    default:
      return { contractSize: 1, pipSize: 0.01, quoteCurrency: 'USD', digits: 2, defaultPrice: 100 }
  }
}
