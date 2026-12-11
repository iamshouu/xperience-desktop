import { removeDoc, removeDocsWhere, upsertDoc } from "../desktop/documents"
import { computeTrade, type ComputedTrade, type Trade } from './trades'

export interface BacktestSet {
  id: string
  title: string
  description: string
  accent: string | null
  cover: string | null
  capital: number
  defaultRiskPct: number
  assets: string[]
  timingFrom: string | null
  timingTo: string | null
  order: number
  createdAt: number
}

export type NewSetDraft = {
  title: string
  assets: string[]
  timingFrom: string | null
  timingTo: string | null
  capital: number
}

export interface BacktestTrade extends Trade {
  setId: string
}

export interface ComputedBacktestTrade extends ComputedTrade {
  setId: string
}

export const BT_ACCENTS = ['#4DA3FF', '#10B981', '#E0A93D', '#E8836F', '#A78BFA', '#5fb8d4']

export const BT_TEMPLATES = [
  'Breakout',
  'Pullback',
  'Reversal',
  'FVG / OB',
  'Trend continuation',
  'Range',
]

function newId(): string {
  return crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

export function newSet(order: number, draft?: Partial<NewSetDraft>): BacktestSet {
  return {
    id: newId(),
    title: draft?.title ?? '',
    description: '',
    accent: BT_ACCENTS[order % BT_ACCENTS.length],
    cover: null,
    capital: draft?.capital ?? 10000,
    defaultRiskPct: 1,
    assets: draft?.assets ?? [],
    timingFrom: draft?.timingFrom ?? null,
    timingTo: draft?.timingTo ?? null,
    order,
    createdAt: Date.now(),
  }
}


export async function saveSet(set: BacktestSet): Promise<void> {
  await upsertDoc('backtestSets', set.id, set)
}

export async function patchSet(id: string, patch: Partial<BacktestSet>): Promise<void> {
  await upsertDoc('backtestSets', id, patch)
}

export async function deleteSet(id: string): Promise<void> {
  await removeDoc('backtestSets', id)
}


export async function addBacktestTrade(
  input: Omit<BacktestTrade, 'id' | 'createdAt'>,
): Promise<BacktestTrade> {
  const trade: BacktestTrade = { ...input, id: newId(), createdAt: Date.now() }
  await upsertDoc('backtestTrades', trade.id, trade)
  return trade
}

export async function saveBacktestTrade(trade: BacktestTrade): Promise<void> {
  await upsertDoc('backtestTrades', trade.id, trade)
}

export async function updateBacktestTrade(id: string, patch: Partial<BacktestTrade>): Promise<void> {
  await upsertDoc('backtestTrades', id, patch)
}

export function newBacktestId(): string {
  return newId()
}

export async function deleteBacktestTrade(id: string): Promise<void> {
  await removeDoc('backtestTrades', id)
}

export async function deleteSetTrades(setId: string): Promise<void> {
  await removeDocsWhere('backtestTrades', 'setId', setId)
}


export function effectiveR(t: ComputedTrade): number {
  if (t.status !== 'closed') return 0
  if (typeof t.rMultiple === 'number' && Number.isFinite(t.rMultiple)) return t.rMultiple
  if (t.effectiveResult === 'be') return 0
  if (t.effectiveResult === 'lose') return -1
  if (t.effectiveResult === 'win') return Math.abs(t.rr ?? 1)
  return t.rr ?? 0
}

export function moneyFor(t: ComputedTrade, capital: number, defaultRiskPct = 0): number {
  const risk = t.riskPct ?? defaultRiskPct
  return capital * (risk / 100) * effectiveR(t)
}

export function computeBacktestTrade(t: BacktestTrade): ComputedBacktestTrade {
  return { ...computeTrade(t), setId: t.setId }
}
