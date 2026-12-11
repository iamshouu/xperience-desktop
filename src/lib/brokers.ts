export type BrokerId =
  | 'bybit'
  | 'fundednext'
  | 'the5ers'
  | 'ftmo'
  | 'fundingpips'
  | 'binance'
  | 'bingx'

export interface BrokerMeta {
  id: BrokerId
  name: string
  accent: string
  mark: string
}

export const BROKERS: BrokerMeta[] = [
  { id: 'bybit',       name: 'Bybit',        accent: '#f7a600', mark: 'By' },
  { id: 'fundednext',  name: 'FundedNext',   accent: '#6c5ce7', mark: 'FN' },
  { id: 'the5ers',     name: 'The 5%ers',    accent: '#f5c518', mark: '5%' },
  { id: 'ftmo',        name: 'FTMO',         accent: '#8a94a6', mark: 'FT' },
  { id: 'fundingpips', name: 'Funding Pips', accent: '#e5e7eb', mark: 'FP' },
  { id: 'binance',     name: 'Binance',      accent: '#f0b90b', mark: 'Bn' },
  { id: 'bingx',       name: 'BingX',        accent: '#2b6cff', mark: 'Bx' },
]

export const BROKER_MAP: Record<BrokerId, BrokerMeta> = BROKERS.reduce(
  (acc, b) => {
    acc[b.id] = b
    return acc
  },
  {} as Record<BrokerId, BrokerMeta>,
)

export function getBroker(id: string | null | undefined): BrokerMeta | null {
  if (!id) return null
  return BROKER_MAP[id as BrokerId] ?? null
}

const BROKER_ALIASES: Record<BrokerId, string[]> = {
  bybit: ['bybit'],
  fundednext: ['fundednext'],
  the5ers: ['the5ers', '5ers'],
  ftmo: ['ftmo'],
  fundingpips: ['fundingpips'],
  binance: ['binance'],
  bingx: ['bingx'],
}

const condense = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

export function detectBroker(name: string | null | undefined): BrokerMeta | null {
  if (!name) return null
  const n = condense(name)
  for (const b of BROKERS) {
    if (BROKER_ALIASES[b.id].some((a) => n.includes(condense(a)))) return b
  }
  return null
}
