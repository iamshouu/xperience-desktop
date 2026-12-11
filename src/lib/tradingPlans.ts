import { refreshCollections, upsertDoc } from "../desktop/documents"
import { assertJournalWritable } from './demoSession'
import { realizedR, realizedPct, type ComputedTrade } from './trades'
import { workspace } from '../desktop/workspace'

/* Trading plans — a written intention for one asset over a period (day / week /
 * month): the narrative the trader expects, a top-down analysis in screenshots,
 * setups to hunt, risk & trade limits. During the period the plan gains updates
 * — appended entries with fresh charts, never overwriting the earlier read.
 * Trades reference a plan via Trade.planId; the plan page then scores
 * discipline against it. Not to be confused with the billing Plan in
 * lib/plans.ts. */

export type PlanPeriod = 'day' | 'week' | 'month'

/* The bias the trader carries into the period. */
export type PlanNarrative = 'bullish' | 'bearish' | 'neutral'

export const NARRATIVES: PlanNarrative[] = ['bullish', 'bearish', 'neutral']

/* Top-down analysis reads the market from the highest timeframe down. */
export const TDA_TIMEFRAMES = ['1M', '1W', '1D', '4h', '1h', '30m', '15m', '5m', '1m'] as const

const TF_RANK = new Map<string, number>(TDA_TIMEFRAMES.map((tf, i) => [tf, i]))

/* HTF first; shots without a timeframe keep their insertion order at the end. */
export function sortByTimeframe<T extends { timeframe?: string | null }>(shots: T[]): T[] {
  return [...shots].sort(
    (a, b) => (TF_RANK.get(a.timeframe ?? '') ?? 99) - (TF_RANK.get(b.timeframe ?? '') ?? 99),
  )
}

/* One frame of the analysis: a chart and what the trader reads on it. Shaped to
 * be a valid TradeScreenshot so ImageLightbox takes it as-is. */
export interface PlanShot {
  id: string
  url: string
  timeframe: string | null
  caption: string
}

/* An entry appended to the plan while the period runs. Old entries are never
 * rewritten — a changed view becomes a new update. */
export interface PlanUpdate {
  id: string
  createdAt: number
  /* Set when this update revises the bias; null when the bias holds. */
  narrative: PlanNarrative | null
  note: string
  shots: PlanShot[]
}

export interface TradingPlan {
  id: string
  createdAt: number
  period: PlanPeriod
  /* Inclusive ISO dates (yyyy-mm-dd). */
  dateFrom: string
  dateTo: string
  title: string
  /* The one asset this plan is written for. */
  symbol: string
  narrative: PlanNarrative
  /* Market view for the period — what the user sees and expects. */
  context: string
  /* Top-down analysis captured when the plan was written. */
  tda: PlanShot[]
  /* Append-only log of in-period reviews. */
  updates: PlanUpdate[]
  setups: string[]
  maxRiskPct: number | null
  maxTrades: number | null
  notes: string
  /* End-of-period reflection, filled when the plan is done. */
  review: string
}

const COLLECTION = 'tradingPlans'

function rndId(): string {
  return crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

export function newPlanId(): string {
  return `tp-${rndId()}`
}

export function newShotId(): string {
  return `ps-${rndId()}`
}

export function newUpdateId(): string {
  return `pu-${rndId()}`
}

/* Stored docs are plain JSON and may predate a field. Read them through this so
 * the UI never maps over an undefined array. */
export function normalizePlan(raw: TradingPlan): TradingPlan {
  return {
    ...raw,
    symbol: raw.symbol ?? '',
    /* 'off' was a day-off bias we dropped — the skipped-trade status covers it. */
    narrative: NARRATIVES.includes(raw.narrative) ? raw.narrative : 'neutral',
    tda: Array.isArray(raw.tda) ? raw.tda : [],
    updates: Array.isArray(raw.updates) ? raw.updates : [],
    setups: Array.isArray(raw.setups) ? raw.setups : [],
    context: raw.context ?? '',
    notes: raw.notes ?? '',
    review: raw.review ?? '',
  }
}

export async function savePlan(plan: TradingPlan): Promise<void> {
  await upsertDoc(COLLECTION, plan.id, plan)
}

export async function patchPlan(id: string, patch: Partial<TradingPlan>): Promise<void> {
  await upsertDoc(COLLECTION, id, patch)
}

export async function deletePlan(plan: TradingPlan): Promise<void> {
  assertJournalWritable()
  await workspace().deleteTradingPlan(plan.id)
  await refreshCollections()
}

/* ── Period helpers ──────────────────────────────────────────────────── */

export function isoOf(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function todayIso(): string {
  return isoOf(new Date())
}

/* `new Date("yyyy-mm-dd")` parses as UTC midnight, which shifts to the previous
 * local day for negative UTC offsets — wrong when the date is then used with
 * local getters. Parse the parts into a local Date instead. */
export function parseIsoLocal(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  if (!y || !m || !d) return new Date(NaN)
  return new Date(y, m - 1, d)
}

/* Range for a period anchored at a date: day = that date; week = Monday through
 * Sunday around it; month = first through last day of its month. */
export function periodRange(period: PlanPeriod, anchor: Date): { from: string; to: string } {
  if (period === 'day') {
    const iso = isoOf(anchor)
    return { from: iso, to: iso }
  }
  if (period === 'week') {
    const d = new Date(anchor)
    const shift = (d.getDay() + 6) % 7 // Monday = 0
    d.setDate(d.getDate() - shift)
    const from = isoOf(d)
    d.setDate(d.getDate() + 6)
    return { from, to: isoOf(d) }
  }
  const from = new Date(anchor.getFullYear(), anchor.getMonth(), 1)
  const to = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0)
  return { from: isoOf(from), to: isoOf(to) }
}

export function planCovers(plan: TradingPlan, dateIso: string): boolean {
  return plan.dateFrom <= dateIso && dateIso <= plan.dateTo
}

export type PlanTimeStatus = 'active' | 'upcoming' | 'done'

export function planTimeStatus(plan: TradingPlan, today = todayIso()): PlanTimeStatus {
  if (today < plan.dateFrom) return 'upcoming'
  if (today > plan.dateTo) return 'done'
  return 'active'
}

/* The plan a new trade should default to: a plan written for the same asset that
 * covers the trade's date, narrowest period first (day beats week beats month),
 * newest on ties. A plan belongs to one asset, so a mismatched symbol never
 * auto-tags. */
const PERIOD_RANK: Record<PlanPeriod, number> = { day: 0, week: 1, month: 2 }

export function defaultPlanFor(dateIso: string, symbol: string, plans: TradingPlan[]): TradingPlan | null {
  let best: TradingPlan | null = null
  for (const p of plans) {
    if (!planCovers(p, dateIso)) continue
    if (p.symbol && p.symbol !== symbol) continue
    if (
      !best ||
      PERIOD_RANK[p.period] < PERIOD_RANK[best.period] ||
      (PERIOD_RANK[p.period] === PERIOD_RANK[best.period] && p.createdAt > best.createdAt)
    ) {
      best = p
    }
  }
  return best
}

/* ── Plan discipline stats ───────────────────────────────────────────── */

export interface PlanStats {
  /* Trades tagged with the plan, split by fate. */
  taken: ComputedTrade[]
  skipped: ComputedTrade[]
  open: number
  /* Closed-trade outcomes. */
  wins: number
  losses: number
  winRate: number | null
  rSum: number
  pctSum: number
  hasPct: boolean
  /* Limit usage. */
  riskUsed: number
  riskLimit: number | null
  tradesUsed: number
  tradesLimit: number | null
}

export function computePlanStats(plan: TradingPlan, trades: ComputedTrade[]): PlanStats {
  const mine = trades.filter((t) => t.planId === plan.id)
  const skipped = mine.filter((t) => t.status === 'skipped')
  const taken = mine.filter((t) => t.status !== 'skipped')
  let wins = 0
  let losses = 0
  let rSum = 0
  let pctSum = 0
  let hasPct = false
  let riskUsed = 0
  let open = 0
  for (const t of taken) {
    if (t.status === 'open') open++
    if (t.riskPct != null && Number.isFinite(t.riskPct)) riskUsed += t.riskPct
    if (t.status !== 'closed') continue
    if (t.effectiveResult === 'win') wins++
    else if (t.effectiveResult === 'lose') losses++
    rSum += realizedR(t)
    const pc = realizedPct(t)
    if (pc != null) {
      pctSum += pc
      hasPct = true
    }
  }
  const decided = wins + losses
  return {
    taken,
    skipped,
    open,
    wins,
    losses,
    winRate: decided > 0 ? (wins / decided) * 100 : null,
    rSum,
    pctSum,
    hasPct,
    riskUsed,
    riskLimit: plan.maxRiskPct,
    tradesUsed: taken.length,
    tradesLimit: plan.maxTrades,
  }
}
