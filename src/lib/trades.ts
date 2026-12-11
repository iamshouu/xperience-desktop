import { removeDoc, upsertDoc } from "../desktop/documents"
import { assertJournalWritable } from './demoSession'
import { reportWriteError } from './reportError'
import type { Stroke } from './systemCards'

export type TradeSide = 'long' | 'short'
export type TradeStatus = 'open' | 'closed' | 'skipped'
export type TradeResult = 'win' | 'lose' | 'be'
export type TradeSession = 'asia' | 'frankfurt' | 'london' | 'ny' | 'off'

export const SESSION_LABELS: Record<TradeSession, string> = {
  asia:      'Asia',
  frankfurt: 'Frankfurt',
  london:    'London',
  ny:        'New York',
  off:       'Off-hours',
}

export const SESSION_COLORS: Record<TradeSession, string> = {
  asia:      '#22d3ee',
  frankfurt: '#c084fc',
  london:    '#fbbf24',
  ny:        '#f87171',
  off:       '#525252',
}

export const SESSION_RANGES: Record<TradeSession, string> = {
  asia:      '00–06',
  frankfurt: '07',
  london:    '08–12',
  ny:        '13–21',
  off:       '22–23',
}

export function sessionForTime(hm: string | null | undefined): TradeSession | null {
  if (!hm || !/^\d{1,2}:\d{1,2}$/.test(hm)) return null
  const [hs, ms] = hm.split(':')
  const h = parseInt(hs, 10)
  const m = parseInt(ms, 10)
  if (Number.isNaN(h) || Number.isNaN(m) || h > 23 || m > 59) return null
  if (h <= 6) return 'asia'
  if (h <= 7) return 'frankfurt'
  if (h <= 12) return 'london'
  if (h <= 21) return 'ny'
  return 'off'
}

export type ChartKind = 'htf' | 'ltf' | 'entry' | 'result'

export const CHART_KINDS: { id: ChartKind; label: string; color: string }[] = [
  { id: 'htf',    label: 'HTF',    color: '#22d3ee' },
  { id: 'ltf',    label: 'LTF',    color: '#fbbf24' },
  { id: 'entry',  label: 'Entry',  color: 'var(--color-ink-50)' },
  { id: 'result', label: 'Result', color: '#4fd98a' },
]

export const CHART_TIMEFRAMES = ['1m', '5m', '15m', '30m', '1h', '4h', '1D', '1W'] as const

export interface TradeScreenshot {
  id: string
  url: string
  caption: string
  kind?: ChartKind | null
  timeframe?: string | null
  scale?: number
}

export interface TradePsych {
  setupNote?: string
  checklist?: string[]
  mindsetBefore?: string[]
  confidence?: number | null
  quality?: string | null
  followedPlan?: 'yes' | 'partly' | 'no' | null
  mindsetAfter?: string[]
  executionRating?: number | null
  mistakes?: string[]
  reviewNote?: string
}

export const MINDSET_BEFORE = ['Calm', 'Focused', 'Confident', 'Anxious', 'FOMO', 'Revenge', 'Tired'] as const
export const MINDSET_AFTER = ['Satisfied', 'Disciplined', 'Relieved', 'Greedy', 'Fearful', 'Frustrated', 'Regret'] as const

export const MISTAKE_TAGS = [
  'Moved stop',
  'Early entry',
  'Late entry',
  'Oversized',
  'Chased price',
  'No clear setup',
  'Moved target',
  'Cut winner early',
  'Held too long',
  'Revenge trade',
  'Ignored news',
] as const

export const RISK_MINDSET = new Set(['Anxious', 'FOMO', 'Revenge', 'Tired', 'Greedy', 'Fearful', 'Frustrated', 'Regret'])

export const ENTRY_CHECKLIST = [
  'HTF bias aligned',
  'Valid POI / zone',
  'LTF confirmation',
  'Risk within limit',
  'No high-impact news',
  'Session timing OK',
] as const

export const QUALITY_GRADES: { id: string; color: string }[] = [
  { id: 'A+', color: '#4fd98a' },
  { id: 'A',  color: '#86d98a' },
  { id: 'B',  color: '#fbbf24' },
  { id: 'C',  color: '#ff9f43' },
  { id: 'D',  color: '#ff6b6b' },
]

// Built-in option labels (checklist / mindset / mistakes). The English string is
// the CANONICAL value stored on the trade; only the displayed label is localized
// (so existing records and RISK_MINDSET checks keep working). Custom user options
// fall through unchanged.
export const OPTION_LABELS: Record<string, { ru: string; uk: string }> = {
  'HTF bias aligned':   { ru: 'Тренд старшего ТФ совпадает', uk: 'Тренд старшого ТФ збігається' },
  'Valid POI / zone':   { ru: 'Валидная зона / POI',         uk: 'Валідна зона / POI' },
  'LTF confirmation':   { ru: 'Подтверждение на младшем ТФ', uk: 'Підтвердження на молодшому ТФ' },
  'Risk within limit':  { ru: 'Риск в пределах лимита',      uk: 'Ризик у межах ліміту' },
  'No high-impact news':{ ru: 'Нет важных новостей',         uk: 'Немає важливих новин' },
  'Session timing OK':  { ru: 'Время сессии подходит',       uk: 'Час сесії підходить' },
  Calm:        { ru: 'Спокойствие',  uk: 'Спокій' },
  Focused:     { ru: 'Фокус',        uk: 'Фокус' },
  Confident:   { ru: 'Уверенность',  uk: 'Впевненість' },
  Anxious:     { ru: 'Тревога',      uk: 'Тривога' },
  FOMO:        { ru: 'FOMO',         uk: 'FOMO' },
  Revenge:     { ru: 'Отыгрыш',      uk: 'Відіграш' },
  Tired:       { ru: 'Усталость',    uk: 'Втома' },
  Satisfied:   { ru: 'Удовлетворение', uk: 'Задоволення' },
  Disciplined: { ru: 'Дисциплина',   uk: 'Дисципліна' },
  Relieved:    { ru: 'Облегчение',   uk: 'Полегшення' },
  Greedy:      { ru: 'Жадность',     uk: 'Жадібність' },
  Fearful:     { ru: 'Страх',        uk: 'Страх' },
  Frustrated:  { ru: 'Фрустрация',   uk: 'Фрустрація' },
  Regret:      { ru: 'Сожаление',    uk: 'Жаль' },
  'Moved stop':       { ru: 'Двигал стоп',         uk: 'Рухав стоп' },
  'Early entry':      { ru: 'Ранний вход',         uk: 'Ранній вхід' },
  'Late entry':       { ru: 'Поздний вход',        uk: 'Пізній вхід' },
  Oversized:          { ru: 'Перебор объёма',      uk: 'Завеликий обсяг' },
  'Chased price':     { ru: 'Догонял цену',        uk: 'Доганяв ціну' },
  'No clear setup':   { ru: 'Нет чёткого сетапа',  uk: 'Немає чіткого сетапу' },
  'Moved target':     { ru: 'Двигал тейк',         uk: 'Рухав тейк' },
  'Cut winner early': { ru: 'Рано закрыл прибыль', uk: 'Рано закрив прибуток' },
  'Held too long':    { ru: 'Передержал',          uk: 'Перетримав' },
  'Revenge trade':    { ru: 'Сделка-отыгрыш',      uk: 'Угода-відіграш' },
  'Ignored news':     { ru: 'Игнор новостей',      uk: 'Зігнорував новини' },
  'No confirmation':    { ru: 'Не было подтверждения', uk: 'Не було підтвердження' },
  'Missed entry':       { ru: 'Пропустил вход',        uk: 'Пропустив вхід' },
  'Risk limit reached': { ru: 'Достигнут лимит риска', uk: 'Досягнуто ліміт ризику' },
  'Changed my mind':    { ru: 'Передумал',             uk: 'Передумав' },
  'News event':         { ru: 'Новости',               uk: 'Новини' },
  'Technical issue':    { ru: 'Техническая проблема',  uk: 'Технічна проблема' },
}

/* Why a planned trade was never taken — presets for Trade.skipReason. */
export const SKIP_REASONS = [
  'No confirmation',
  'Missed entry',
  'Risk limit reached',
  'Changed my mind',
  'News event',
  'Technical issue',
] as const

/* Setups already used on saved trades, first seen first. Synced across devices,
 * unlike the device-local TagInput history — so suggestions stay consistent. */
export function usedSetups(trades: { setup?: string | null }[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const tr of trades) {
    const s = tr.setup?.trim()
    if (s && !seen.has(s.toLowerCase())) {
      seen.add(s.toLowerCase())
      out.push(s)
    }
  }
  return out
}

export function optionLabel(value: string, lang: string): string {
  if (lang === 'en') return value
  const m = OPTION_LABELS[value]
  return m ? (lang === 'uk' ? m.uk : m.ru) : value
}

export interface Trade {
  id: string
  createdAt: number
  date: string
  accountId: string | null
  symbol: string
  side: TradeSide
  entry: number | null
  exit: number | null
  stop: number | null
  takeProfit: number | null
  size: number | null
  rr: number | null
  riskPct: number | null
  setup: string
  notes: string
  status: TradeStatus
  result?: TradeResult | null
  session?: TradeSession | null
  entryTime?: string | null
  exitTime?: string | null
  // Exit calendar date for multi-day (swing) positions. Absent/equal to `date`
  // means the trade opened and closed the same day (intraday).
  exitDate?: string | null
  htfPoi?: string | null
  ltfEntry?: string | null
  screenshots?: TradeScreenshot[]
  psych?: TradePsych | null
  tags?: string[]
  favourite?: boolean
  chartDrawings?: Stroke[]
  mae?: number | null
  mfe?: number | null
  externalId?: string | null
  // Same setup taken across multiple accounts: trades sharing a linkId are one
  // logical trade. They keep separate per-account records (own accountId/risk);
  // the journal merges them into one row with allocation-weighted return.
  linkId?: string | null
  // Trading plan this trade belongs to (lib/tradingPlans.ts), if any.
  planId?: string | null
  // For status 'skipped': why the planned trade was never taken. Skipped trades
  // never entered the market — they carry no result and stay out of all stats.
  skipReason?: string | null
}

export interface ComputedTrade extends Trade {
  rMultiple: number | null
  win: boolean | null
  pnlAbs: number | null
  holdMs: number | null
  effectiveResult: TradeResult | null
}

function newId(): string {
  return crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

type OverlayListener = () => void
const _added = new Map<string, Trade>()
const _patches = new Map<string, Partial<Trade>>()
const _removed = new Set<string>()
const _overlayListeners = new Set<OverlayListener>()
function emitOverlay() {
  _overlayListeners.forEach((l) => l())
}

export function clearTradeOverlay(): void {
  if (_added.size === 0 && _patches.size === 0 && _removed.size === 0) return
  _added.clear()
  _patches.clear()
  _removed.clear()
  emitOverlay()
}

export function subscribeTradeOverlay(listener: OverlayListener): () => void {
  _overlayListeners.add(listener)
  return () => {
    _overlayListeners.delete(listener)
  }
}

export function applyTradeOverlay(base: Trade[]): Trade[] {
  if (_added.size === 0 && _patches.size === 0 && _removed.size === 0) return base
  const byId = new Map(base.map((t) => [t.id, t]))
  for (const [id, t] of _added) {
    const cur = byId.get(id)
    byId.set(id, cur ? { ...cur, ...t } : t)
  }
  for (const [id, patch] of _patches) {
    const cur = byId.get(id)
    if (cur) byId.set(id, { ...cur, ...patch })
  }
  for (const id of _removed) byId.delete(id)
  return [...byId.values()]
}

export function reconcileOverlay(base: Trade[]): void {
  if (_added.size === 0 && _patches.size === 0 && _removed.size === 0) return
  const byId = new Map(base.map((t) => [t.id, t as unknown as Record<string, unknown>]))
  const norm = (v: unknown) => (v === '' || v == null ? null : v)
  const sameVal = (a: unknown, b: unknown) =>
    JSON.stringify(norm(a)) === JSON.stringify(norm(b))
  const serverHasAll = (srv: Record<string, unknown> | undefined, obj: Record<string, unknown>) =>
    !!srv && Object.keys(obj).every((k) => sameVal(srv[k], obj[k]))
  for (const [id, t] of _added) {
    if (serverHasAll(byId.get(id), t as unknown as Record<string, unknown>)) _added.delete(id)
  }
  for (const [id, patch] of _patches) {
    if (serverHasAll(byId.get(id), patch)) _patches.delete(id)
  }
  for (const id of _removed) {
    if (!byId.has(id)) _removed.delete(id)
  }
}

export async function addTrade(input: Omit<Trade, 'id' | 'createdAt'>): Promise<Trade> {
  assertJournalWritable()
  const trade: Trade = {
    ...input,
    id: newId(),
    createdAt: Date.now(),
  }
  _added.set(trade.id, trade)
  emitOverlay()
  try {
    await upsertDoc('trades', trade.id, trade)
  } catch (e) {
    _added.delete(trade.id)
    emitOverlay()
    reportWriteError('create trade', e)
    throw e
  }
  return trade
}

export async function updateTrade(id: string, patch: Partial<Trade>): Promise<void> {
  assertJournalWritable()
  const previousAdded = _added.get(id)
  const previousPatch = _patches.get(id)
  const pendingAdded = previousAdded ? { ...previousAdded, ...patch } : undefined
  const pendingPatch = { ...previousPatch, ...patch }
  if (pendingAdded) _added.set(id, pendingAdded)
  else _patches.set(id, pendingPatch)
  emitOverlay()
  try {
    await upsertDoc('trades', id, patch)
  } catch (e) {
    if (pendingAdded && _added.get(id) === pendingAdded) _added.set(id, previousAdded!)
    if (!pendingAdded && _patches.get(id) === pendingPatch) {
      if (previousPatch) _patches.set(id, previousPatch)
      else _patches.delete(id)
    }
    emitOverlay()
    reportWriteError('update trade', e)
  }
}

export async function deleteTrade(id: string): Promise<void> {
  assertJournalWritable()
  _added.delete(id)
  _patches.delete(id)
  _removed.add(id)
  emitOverlay()
  try {
    await removeDoc('trades', id)
  } catch (e) {
    reportWriteError('delete trade', e)
  }
}

/** Link 2+ trades as one logical multi-account trade (shared linkId). */
export async function linkTrades(ids: string[]): Promise<void> {
  assertJournalWritable()
  if (ids.length < 2) return
  const linkId = newId()
  await Promise.all(ids.map((id) => updateTrade(id, { linkId })))
}

/** Break a link group: clear linkId on the given trades. */
export async function unlinkTrades(ids: string[]): Promise<void> {
  assertJournalWritable()
  if (ids.length === 0) return
  await Promise.all(ids.map((id) => updateTrade(id, { linkId: null })))
}

// Entry/exit instant in ms from date (+ optional HH:MM); drives hold duration.
function tradeMs(dateStr: string, time?: string | null): number | null {
  if (!dateStr) return null
  const hhmm = time && /^\d{2}:\d{2}/.test(time) ? time.slice(0, 5) : '00:00'
  const ms = new Date(`${dateStr}T${hhmm}:00`).getTime()
  return Number.isNaN(ms) ? null : ms
}

export function computeTrade(t: Trade): ComputedTrade {
  const explicit: TradeResult | null = t.result ?? null

  const entryMs = tradeMs(t.date, t.entryTime)
  const exitMs = t.status === 'closed' ? tradeMs(t.exitDate ?? t.date, t.exitTime) : null
  const holdMs = entryMs != null && exitMs != null && exitMs >= entryMs ? exitMs - entryMs : null

  if (t.status !== 'closed' || t.exit == null || t.entry == null) {
    return {
      ...t,
      rMultiple: null,
      win: null,
      pnlAbs: null,
      holdMs,
      effectiveResult: t.status === 'closed' ? explicit : null,
    }
  }
  const direction = t.side === 'long' ? 1 : -1
  const move = (t.exit - t.entry) * direction
  let rMultiple: number | null = null
  if (t.stop != null) {
    const risk = Math.abs(t.entry - t.stop)
    if (risk > 0) rMultiple = move / risk
  }
  const pnlAbs = t.size != null ? move * t.size : null
  const inferred: TradeResult = move > 0 ? 'win' : move < 0 ? 'lose' : 'be'
  const effectiveResult: TradeResult = inferred
  const computedWin = effectiveResult === 'win'
  return { ...t, rMultiple, win: computedWin, pnlAbs, holdMs, effectiveResult }
}

export function realizedR(t: ComputedTrade): number {
  if (t.status !== 'closed') return 0
  if (t.rMultiple != null && Number.isFinite(t.rMultiple)) return t.rMultiple
  const r = t.effectiveResult
  if (r === 'be') return 0
  if (r === 'lose') return -1
  if (r === 'win') return t.rr != null && Number.isFinite(t.rr) ? Math.abs(t.rr) : 1
  return 0
}

export function realizedPnl(t: ComputedTrade, capital: number): number | null {
  if (t.status !== 'closed') return null
  if (t.riskPct != null) return realizedR(t) * (t.riskPct / 100) * capital
  return t.pnlAbs ?? null
}

export function realizedPct(t: ComputedTrade): number | null {
  if (t.status !== 'closed') return null
  if (t.riskPct != null) return realizedR(t) * t.riskPct
  return null
}

/** Whole days a position was held (0 = intraday / same day). */
export function holdDays(t: Pick<Trade, 'date' | 'exitDate'>): number {
  if (!t.exitDate || t.exitDate === t.date) return 0
  const a = new Date(`${t.date}T00:00:00`).getTime()
  const b = new Date(`${t.exitDate}T00:00:00`).getTime()
  if (Number.isNaN(a) || Number.isNaN(b) || b < a) return 0
  return Math.round((b - a) / 86_400_000)
}

/** Compact hold-duration label, e.g. "6d 4h" / "1h 30m" / "45m". `u` carries the
 *  localized day/hour/minute suffixes. Minutes are dropped once it spans days. */
export function formatHold(ms: number | null, u: { d: string; h: string; m: string }): string | null {
  if (ms == null || ms < 0) return null
  const totalMin = Math.round(ms / 60000)
  const days = Math.floor(totalMin / 1440)
  const hours = Math.floor((totalMin % 1440) / 60)
  const mins = totalMin % 60
  const parts: string[] = []
  if (days) parts.push(`${days}${u.d}`)
  if (hours) parts.push(`${hours}${u.h}`)
  if (mins && !days) parts.push(`${mins}${u.m}`)
  return parts.length ? parts.join(' ') : `0${u.m}`
}
