import { realizedR, realizedPnl } from './trades'
import type { ComputedTrade } from './trades'
import type { DateRange } from '../hooks/useDashboardData'
import type { Currency } from './profile'
import { formatMoney } from './profile'
import type { Lang } from './i18n'

export interface CapitalCtx {
  capitalFor: (t: ComputedTrade) => number
  totalCapital: number
}

export type AnalysisType = 'quarter' | 'month'

export interface AnalysisSnapshot {
  capturedAt: number
  currency: Currency
  stats: {
    count: number
    netPnl: number
    expectancyR: number
    winRate: number
    followedPlanPct: number | null
  }
}

export interface Analysis {
  id: string
  type: AnalysisType
  period: string
  createdAt: number
  updatedAt?: number
  version?: 1 | 2 | 3
  cursor?: number
  title?: string
  answers: Record<string, string>
  stage: number
  status: 'draft' | 'done'
  snapshot?: AnalysisSnapshot
}

function newId(): string {
  return crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

export function newAnalysis(type: AnalysisType, period: string): Analysis {
  const now = Date.now()
  return {
    id: newId(),
    type,
    period,
    createdAt: now,
    updatedAt: now,
    version: 3,
    cursor: 0,
    answers: {},
    stage: 0,
    status: 'draft',
  }
}


const pad = (n: number) => String(n).padStart(2, '0')
const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

const MONTHS: Record<Lang, string[]> = {
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  ru: ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'],
  uk: ['Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень', 'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень'],
}

export function currentPeriodKey(type: AnalysisType, now: Date = new Date()): string {
  const y = now.getFullYear()
  if (type === 'quarter') return `${y}-Q${Math.floor(now.getMonth() / 3) + 1}`
  return `${y}-${pad(now.getMonth() + 1)}`
}

export function rangeForPeriod(type: AnalysisType, period: string): DateRange {
  if (type === 'quarter') {
    const [y, q] = period.split('-Q').map(Number)
    const qi = (q || 1) - 1
    return { from: dateKey(new Date(y, qi * 3, 1)), to: dateKey(new Date(y, qi * 3 + 3, 0)) }
  }
  const [y, m] = period.split('-').map(Number)
  return { from: dateKey(new Date(y, (m || 1) - 1, 1)), to: dateKey(new Date(y, m || 1, 0)) }
}

export function shiftPeriod(type: AnalysisType, period: string, delta: number): string {
  if (type === 'quarter') {
    const [y, q] = period.split('-Q').map(Number)
    const idx = y * 4 + (q - 1) + delta
    return `${Math.floor(idx / 4)}-Q${(idx % 4) + 1}`
  }
  const [y, m] = period.split('-').map(Number)
  const idx = y * 12 + (m - 1) + delta
  return `${Math.floor(idx / 12)}-${pad((idx % 12) + 1)}`
}

export function recentPeriods(type: AnalysisType, count = 8): string[] {
  const cur = currentPeriodKey(type)
  return Array.from({ length: count }, (_, i) => shiftPeriod(type, cur, -i))
}

export function periodLabel(type: AnalysisType, period: string, lang: Lang): string {
  if (type === 'quarter') {
    const [y, q] = period.split('-Q')
    return `Q${q} ${y}`
  }
  const [y, m] = period.split('-').map(Number)
  return `${MONTHS[lang][(m || 1) - 1]} ${y}`
}

export function typeLabel(type: AnalysisType, lang: Lang): string {
  if (lang === 'ru') return type === 'quarter' ? 'Квартал' : 'Месяц'
  if (lang === 'uk') return type === 'quarter' ? 'Квартал' : 'Місяць'
  return type === 'quarter' ? 'Quarter' : 'Month'
}


function money(t: ComputedTrade, capital: number): number {
  return realizedPnl(t, capital) ?? 0
}

export interface PeriodStats {
  count: number
  wins: number
  losses: number
  bes: number
  winRate: number
  netPnl: number
  netR: number
  avgWinR: number
  avgLossR: number
  expectancyR: number
  avgWin: number
  avgLoss: number
  maxDD: number
  maxDDPct: number
  profitFactor: number
  equityPath: number[]
  mistakeCount: number
  followedPlanPct: number | null
}

export const EMPTY_STATS: PeriodStats = {
  count: 0, wins: 0, losses: 0, bes: 0, winRate: 0, netPnl: 0, netR: 0,
  avgWinR: 0, avgLossR: 0, expectancyR: 0, avgWin: 0, avgLoss: 0, maxDD: 0, maxDDPct: 0,
  profitFactor: 0, equityPath: [0], mistakeCount: 0, followedPlanPct: null,
}

export function realizedTradeDate(t: Pick<ComputedTrade, 'date' | 'exitDate' | 'status'>): string {
  return t.status === 'closed' ? (t.exitDate || t.date) : t.date
}

function inRange(t: ComputedTrade, range: DateRange | null): boolean {
  if (!range) return true
  const date = realizedTradeDate(t)
  return date >= range.from && date <= range.to
}

export function computePeriodStats(
  trades: ComputedTrade[],
  range: DateRange | null,
  ctx: CapitalCtx,
): PeriodStats {
  const closed = trades
    .filter((t) => t.status === 'closed' && inRange(t, range))
    .sort((a, b) => {
      const aDate = realizedTradeDate(a)
      const bDate = realizedTradeDate(b)
      return aDate < bDate ? -1 : aDate > bDate ? 1 : a.createdAt - b.createdAt
    })

  if (closed.length === 0) return { ...EMPTY_STATS }

  let wins = 0, losses = 0, bes = 0, netR = 0, netPnl = 0
  let grossWin = 0, grossLoss = 0
  const winRs: number[] = []
  const lossRs: number[] = []
  let mistakeCount = 0, planRated = 0, planFollowed = 0
  const equityPath = [0]
  let running = 0, peak = 0, maxDD = 0

  for (const t of closed) {
    const r = realizedR(t)
    const m = money(t, ctx.capitalFor(t))
    netR += r
    netPnl += m
    if (t.effectiveResult === 'win') { wins++; winRs.push(r); grossWin += m }
    else if (t.effectiveResult === 'lose') { losses++; lossRs.push(Math.abs(r)); grossLoss += Math.abs(m) }
    else bes++

    running += m
    equityPath.push(running)
    if (running > peak) peak = running
    if (peak - running > maxDD) maxDD = peak - running

    mistakeCount += t.psych?.mistakes?.length ?? 0
    if (t.psych?.followedPlan) { planRated++; if (t.psych.followedPlan === 'yes') planFollowed++ }
  }

  const decided = wins + losses
  const avgWinMoney = wins > 0 ? grossWin / wins : 0
  const avgLossMoney = losses > 0 ? -grossLoss / losses : 0

  return {
    count: closed.length,
    wins, losses, bes,
    winRate: decided > 0 ? (wins / decided) * 100 : 0,
    netPnl,
    netR,
    avgWinR: winRs.length ? winRs.reduce((a, b) => a + b, 0) / winRs.length : 0,
    avgLossR: lossRs.length ? lossRs.reduce((a, b) => a + b, 0) / lossRs.length : 0,
    expectancyR: netR / closed.length,
    avgWin: avgWinMoney,
    avgLoss: avgLossMoney,
    maxDD,
    maxDDPct: ctx.totalCapital > 0 ? (maxDD / ctx.totalCapital) * 100 : 0,
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? Infinity : 0,
    equityPath,
    mistakeCount,
    followedPlanPct: planRated > 0 ? (planFollowed / planRated) * 100 : null,
  }
}

export function computeBaseline(
  trades: ComputedTrade[],
  type: AnalysisType,
  period: string,
  ctx: CapitalCtx,
  lookback = 8,
): PeriodStats | null {
  const samples: PeriodStats[] = []
  for (let i = 1; i <= lookback; i++) {
    const key = shiftPeriod(type, period, -i)
    const s = computePeriodStats(trades, rangeForPeriod(type, key), ctx)
    if (s.count > 0) samples.push(s)
  }
  if (samples.length === 0) return null
  const avg = (pick: (s: PeriodStats) => number) =>
    samples.reduce((a, s) => a + pick(s), 0) / samples.length
  const pfSamples = samples.filter((s) => Number.isFinite(s.profitFactor))
  return {
    ...EMPTY_STATS,
    count: avg((s) => s.count),
    winRate: avg((s) => s.winRate),
    netPnl: avg((s) => s.netPnl),
    netR: avg((s) => s.netR),
    avgWinR: avg((s) => s.avgWinR),
    avgLossR: avg((s) => s.avgLossR),
    expectancyR: avg((s) => s.expectancyR),
    avgWin: avg((s) => s.avgWin),
    avgLoss: avg((s) => s.avgLoss),
    maxDD: avg((s) => s.maxDD),
    maxDDPct: avg((s) => s.maxDDPct),
    profitFactor: pfSamples.length ? pfSamples.reduce((a, s) => a + s.profitFactor, 0) / pfSamples.length : 0,
    mistakeCount: avg((s) => s.mistakeCount),
    followedPlanPct: null,
    equityPath: [0],
  }
}


export interface CapitalPoint {
  i: number
  date: string | null
  equity: number
  peak: number
  dd: number
  delta: number
  symbol: string | null
}

export function buildCapitalSeries(
  trades: ComputedTrade[],
  range: DateRange | null,
  ctx: CapitalCtx,
): CapitalPoint[] {
  const closed = trades
    .filter((t) => t.status === 'closed' && inRange(t, range))
    .sort((a, b) => {
      const aDate = realizedTradeDate(a)
      const bDate = realizedTradeDate(b)
      return aDate < bDate ? -1 : aDate > bDate ? 1 : a.createdAt - b.createdAt
    })

  const pts: CapitalPoint[] = [{ i: 0, date: range?.from ?? null, equity: 0, peak: 0, dd: 0, delta: 0, symbol: null }]
  let running = 0
  let peak = 0
  closed.forEach((t, idx) => {
    const m = money(t, ctx.capitalFor(t))
    const date = realizedTradeDate(t)
    running += m
    if (running > peak) peak = running
    pts.push({ i: idx + 1, date, equity: running, peak, dd: running - peak, delta: m, symbol: t.symbol })
  })
  return pts
}


export type MetricId =
  | 'net' | 'winRate' | 'avgRR' | 'avgLossR' | 'expectancy' | 'avgWin' | 'avgLoss'
  | 'maxDD' | 'profitFactor' | 'tradeCount' | 'mistakes' | 'planFollowed'

interface MetricDef {
  label: { en: string; ru: string; uk: string }
  value: (s: PeriodStats) => number
  format: (n: number, c: Currency) => string
  good: 'higher' | 'lower'
  compare?: boolean
}

const fmtR = (n: number) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(2)}R`
const fmtPct = (n: number) => `${Math.round(n)}%`
const fmtMoneySigned = (n: number, c: Currency) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${formatMoney(Math.abs(n), c)}`

const METRICS: Record<MetricId, MetricDef> = {
  net:          { label: { en: 'Net P&L', ru: 'Итог периода', uk: 'Підсумок періоду' }, value: (s) => s.netPnl, format: fmtMoneySigned, good: 'higher', compare: true },
  winRate:      { label: { en: 'Profitable trades', ru: 'Прибыльных сделок', uk: 'Прибуткових угод' }, value: (s) => s.winRate, format: (n) => fmtPct(n), good: 'higher', compare: true },
  avgRR:        { label: { en: 'Average winning R', ru: 'Средний R прибыльной сделки', uk: 'Середній R прибуткової угоди' }, value: (s) => s.avgWinR, format: (n) => `${n.toFixed(2)}R`, good: 'higher', compare: true },
  avgLossR:     { label: { en: 'Average losing R', ru: 'Средний R убыточной сделки', uk: 'Середній R збиткової угоди' }, value: (s) => s.avgLossR, format: (n) => n > 0 ? `−${n.toFixed(2)}R` : '—', good: 'lower', compare: true },
  expectancy:   { label: { en: 'Expected R per trade', ru: 'Ожидание на сделку', uk: 'Очікування на угоду' }, value: (s) => s.expectancyR, format: (n) => fmtR(n), good: 'higher', compare: true },
  avgWin:       { label: { en: 'Average profit', ru: 'Средняя прибыль', uk: 'Середній прибуток' }, value: (s) => s.avgWin, format: fmtMoneySigned, good: 'higher' },
  avgLoss:      { label: { en: 'Average loss', ru: 'Средний убыток', uk: 'Середній збиток' }, value: (s) => s.avgLoss, format: fmtMoneySigned, good: 'higher' },
  maxDD:        { label: { en: 'Maximum drawdown', ru: 'Максимальная просадка', uk: 'Максимальна просадка' }, value: (s) => s.maxDD, format: (n, c) => formatMoney(n, c), good: 'lower', compare: true },
  profitFactor: { label: { en: 'Profit factor', ru: 'Профит-фактор', uk: 'Профіт-фактор' }, value: (s) => s.profitFactor, format: (n) => (Number.isFinite(n) ? n.toFixed(2) : '∞'), good: 'higher', compare: true },
  tradeCount:   { label: { en: 'Number of trades', ru: 'Количество сделок', uk: 'Кількість угод' }, value: (s) => s.count, format: (n) => String(Math.round(n)), good: 'higher', compare: true },
  mistakes:     { label: { en: 'Mistakes', ru: 'Ошибки', uk: 'Помилки' }, value: (s) => s.mistakeCount, format: (n) => String(Math.round(n)), good: 'lower' },
  planFollowed: { label: { en: 'Plan followed', ru: 'План соблюдён', uk: 'План дотримано' }, value: (s) => s.followedPlanPct ?? 0, format: (n) => fmtPct(n), good: 'higher' },
}

export interface MetricDisplay {
  label: string
  value: string
  baselineValue?: string
  tone?: 'up' | 'down' | 'flat'
}

export function metricDisplay(
  id: MetricId,
  stats: PeriodStats,
  baseline: PeriodStats | null,
  currency: Currency,
  lang: Lang,
): MetricDisplay {
  const def = METRICS[id]
  const v = def.value(stats)
  const out: MetricDisplay = { label: def.label[lang], value: def.format(v, currency) }
  if (id === 'planFollowed' && stats.followedPlanPct == null) out.value = '—'
  if (def.compare && baseline) {
    const b = def.value(baseline)
    const diff = v - b
    const better = def.good === 'higher' ? diff > 0 : diff < 0
    const flat = Math.abs(diff) < 1e-9
    out.tone = flat ? 'flat' : better ? 'up' : 'down'
    out.baselineValue = def.format(b, currency)
  }
  return out
}

export interface RiskRewardScenario {
  profitFactor: number
  expectancyR: number
  breakEvenWinRate: number
  requiredRewardR: number
}

export function calculateRiskRewardScenario(
  winRatePercent: number,
  rewardR: number,
  lossR = 1,
): RiskRewardScenario {
  const winRate = Math.min(100, Math.max(0, winRatePercent)) / 100
  const reward = Math.max(0, rewardR)
  const loss = Math.max(0.01, lossR)
  const lossRate = 1 - winRate
  return {
    profitFactor: lossRate === 0 ? (reward > 0 ? Infinity : 0) : (winRate * reward) / (lossRate * loss),
    expectancyR: (winRate * reward) - (lossRate * loss),
    breakEvenWinRate: (loss / (reward + loss)) * 100,
    requiredRewardR: winRate === 0 ? Infinity : (lossRate * loss) / winRate,
  }
}


type Bi = { en: string; ru: string; uk: string }

export interface ReviewQuestion {
  id: string
  label: Bi
  help?: Bi
  metrics?: MetricId[]
}

export interface ReviewStage {
  id: string
  title: Bi
  intro?: Bi
  optional?: boolean
  showEquity?: boolean
  questions: ReviewQuestion[]
}

export const STAGES: ReviewStage[] = [
  {
    id: 'performance',
    title: { en: 'Performance', ru: 'Производительность', uk: 'Продуктивність' },
    intro: {
      en: 'The numbers beside each question are this period vs your own average of previous periods. Explain what is behind them.',
      ru: 'Цифры рядом с вопросом — этот период против твоего среднего по прошлым периодам. Объясни, почему они такие.',
      uk: 'Цифри поряд із запитанням — цей період проти твого середнього за минулі періоди. Поясни, чому вони саме такі.',
    },
    showEquity: true,
    questions: [
      {
        id: 'perf.net',
        label: { en: 'Did you make more or less money than usual this period — and what caused the difference?', ru: 'Заработал больше или меньше обычного за период — и из-за чего такая разница?', uk: 'Заробив більше чи менше за звичайне цього періоду — і через що така різниця?' },
        help: { en: 'Net P&L is the period’s total profit/loss. Comparing it to your average shows whether this was a strong or weak period, and points to what to repeat or fix.', ru: 'Net P&L — суммарная прибыль/убыток за период. Сравнение со средним показывает, сильный период или слабый, и подсказывает, что повторять, а что чинить.', uk: 'Net P&L — сумарний прибуток/збиток за період. Порівняння із середнім показує, сильний період чи слабкий, і підказує, що повторювати, а що виправляти.' },
        metrics: ['net', 'profitFactor'],
      },
      {
        id: 'perf.wr',
        label: { en: 'Did your win rate (share of decided trades that won) go up or down versus your average, and why?', ru: 'Винрейт (доля выигранных из решённых сделок) вырос или упал против обычного — и почему?', uk: 'Вінрейт (частка виграних із вирішених угод) виріс чи впав проти звичайного — і чому?' },
        help: { en: 'Win rate is the share of decided trades that won. On its own it means little — a high or low number only matters next to your reward-to-risk.', ru: 'Винрейт — доля выигранных из решённых сделок (win+lose). Сам по себе мало значит: высокий или низкий важен только в связке с соотношением риск/прибыль.', uk: 'Вінрейт — частка виграних із вирішених угод (win+lose). Сам по собі мало означає: високий чи низький важливий лише у зв’язці зі співвідношенням ризик/прибуток.' },
        metrics: ['winRate'],
      },
      {
        id: 'perf.rr',
        label: { en: 'Is the ratio between your average win and average loss sufficient for trading to remain profitable at the current win rate?', ru: 'Достаточно ли соотношения среднего выигрыша к среднему убытку при текущем винрейте, чтобы торговля оставалась прибыльной?', uk: 'Чи достатнє співвідношення середнього виграшу до середнього збитку за поточного вінрейту, щоб торгівля залишалася прибутковою?' },
        help: { en: 'Win rate and realized reward-to-risk work together. Profit Factor and expectancy show whether their current combination produces a positive edge.', ru: 'Винрейт и фактическое соотношение выигрыша к убытку работают только вместе. Профит-фактор и ожидание показывают, создаёт ли их текущая комбинация положительное преимущество.', uk: 'Вінрейт і фактичне співвідношення виграшу до збитку працюють лише разом. Профіт-фактор та очікування показують, чи створює їхня поточна комбінація позитивну перевагу.' },
        metrics: ['winRate', 'avgRR', 'avgLossR', 'profitFactor', 'expectancy'],
      },
      {
        id: 'perf.dd',
        label: { en: 'Was your biggest capital drop (max drawdown) within a level you’re comfortable with? Why or why not?', ru: 'Твоё самое большое падение капитала (max drawdown) осталось в комфортных пределах? Почему да/нет?', uk: 'Чи залишилося твоє найбільше падіння капіталу (max drawdown) у комфортних межах? Чому так/ні?' },
        help: { en: 'Max drawdown is the biggest peak-to-trough fall in your capital — it measures risk and survivability. Too deep means your sizing or stops let losses run.', ru: 'Max drawdown — наибольшее падение капитала от пика до дна; мера риска и живучести. Слишком глубокая — значит размер позиции или стопы дают убыткам разрастись.', uk: 'Max drawdown — найбільше падіння капіталу від піку до дна; міра ризику та живучості. Надто глибока — отже, розмір позиції або стопи дають збиткам розростатися.' },
        metrics: ['maxDD'],
      },
      {
        id: 'perf.profit',
        label: { en: 'Does the strategy make money on average? Look at your average win vs average loss and your expectancy per trade.', ru: 'Зарабатывает ли стратегия в среднем? Посмотри средний выигрыш против среднего убытка и ожидание (expectancy) на сделку.', uk: 'Чи заробляє стратегія в середньому? Поглянь на середній виграш проти середнього збитку та очікування (expectancy) на угоду.' },
        help: { en: 'Expectancy is the average R per trade — positive means a real edge. But edge needs win rate and avg-win-vs-loss together; either alone can mislead.', ru: 'Expectancy — средний R на сделку; плюс значит реальный эдж. Но эдж даёт винрейт вместе с соотношением выигрыша к убытку: по одному легко обмануться.', uk: 'Expectancy — середній R на угоду; плюс означає реальний едж. Але едж дає вінрейт разом зі співвідношенням виграшу до збитку: за одним легко помилитися.' },
        metrics: ['avgWin', 'avgLoss', 'expectancy'],
      },
      {
        id: 'perf.count',
        label: { en: 'How many trades did you take, and was that the right amount — not over- or under-trading?', ru: 'Сколько сделок ты взял и это нормальное число — не пере- и не недоторговывал?', uk: 'Скільки угод ти взяв і чи це нормальна кількість — не пере- і не недоторговував?' },
        help: { en: 'Trade count is your activity level. Too few starves the edge; too many usually means forcing weak setups. Compare it to your average.', ru: 'Количество сделок — уровень активности. Слишком мало душит эдж; слишком много обычно значит, что насилуешь слабые сетапы. Сравни со средним.', uk: 'Кількість угод — рівень активності. Замало душить едж; забагато зазвичай означає, що силуєш слабкі сетапи. Порівняй із середнім.' },
        metrics: ['tradeCount'],
      },
    ],
  },
  {
    id: 'drawdowns',
    title: { en: 'Drawdowns & stability', ru: 'Просадки и стабильность', uk: 'Просідання та стабільність' },
    questions: [
      {
        id: 'dd.cause',
        label: { en: 'What actually caused your drawdowns — specific setups, sessions, assets or conditions?', ru: 'Что именно вызвало твои просадки — конкретные сетапы, сессии, активы или условия?', uk: 'Що саме спричинило твої просідання — конкретні сетапи, сесії, активи чи умови?' },
        help: { en: 'Pinpointing the source turns a vague “bad streak” into a concrete pattern you can avoid or size down.', ru: 'Когда находишь источник, расплывчатая «полоса невезения» превращается в конкретный паттерн, который можно избегать или уменьшать в риске.', uk: 'Коли знаходиш джерело, розпливчаста «смуга невдач» перетворюється на конкретний патерн, який можна уникати або зменшувати в ризику.' },
        metrics: ['maxDD'],
      },
      {
        id: 'dd.rules',
        label: { en: 'Did your drawdowns happen mostly when you broke your own rules, or even when you followed your plan?', ru: 'Просадки случались в основном когда ты нарушал правила — или даже когда шёл по плану?', uk: 'Просідання траплялися переважно коли ти порушував правила — чи навіть коли йшов за планом?' },
        help: { en: 'If losses cluster when you deviate, it’s a discipline problem, not the strategy. If they happen on-plan, the edge itself needs work.', ru: 'Если убытки кучкуются там, где ты отступал от плана — проблема в дисциплине, а не в стратегии. Если по плану — дорабатывать нужно сам эдж.', uk: 'Якщо збитки купчаться там, де ти відступав від плану — проблема в дисципліні, а не в стратегії. Якщо за планом — доопрацьовувати потрібно сам едж.' },
        metrics: ['planFollowed'],
      },
      {
        id: 'dd.stable',
        label: { en: 'Is your equity curve steady, or does it swing between big runs and deep dips? Why?', ru: 'Кривая капитала ровная или скачет между сильными разгонами и глубокими провалами? Почему?', uk: 'Крива капіталу рівна чи стрибає між сильними розгонами та глибокими провалами? Чому?' },
        help: { en: 'Stability shows how repeatable your results are. A smooth curve is easier to scale and trust; a jagged one hides extra risk.', ru: 'Стабильность показывает, насколько результат повторяем. Ровную кривую проще масштабировать и ей доверять; рваная прячет лишний риск.', uk: 'Стабільність показує, наскільки результат повторюваний. Рівну криву простіше масштабувати та їй довіряти; рвана ховає зайвий ризик.' },
      },
      {
        id: 'dd.edge',
        label: { en: 'In which conditions does your edge disappear — certain markets, volatility, times or instruments? (When setups stop working)', ru: 'В каких условиях твой эдж пропадает — определённые рынки, волатильность, время или инструменты? (Когда сетапы перестают работать)', uk: 'За яких умов твій едж зникає — певні ринки, волатильність, час чи інструменти? (Коли сетапи перестають працювати)' },
        help: { en: 'Edge decay is when a setup stops working in some context. Knowing where you have no edge tells you when to stand aside.', ru: 'Edge decay — когда сетап перестаёт работать в каком-то контексте. Понимание, где эджа нет, подсказывает, когда лучше постоять в стороне.', uk: 'Edge decay — коли сетап перестає працювати в якомусь контексті. Розуміння, де еджу немає, підказує, коли краще постояти осторонь.' },
      },
    ],
  },
  {
    id: 'positions',
    title: { en: 'Strengths & positions', ru: 'Сильные стороны и позиции', uk: 'Сильні сторони та позиції' },
    questions: [
      {
        id: 'pos.sw',
        label: { en: 'What were your clearest strengths and weaknesses this period?', ru: 'В чём были твои самые явные сильные и слабые стороны за период?', uk: 'У чому були твої найочевидніші сильні та слабкі сторони за період?' },
        help: { en: 'Naming strengths tells you what to lean into; naming weaknesses tells you what to limit. Both feed the improvement plan.', ru: 'Назвал сильные стороны — знаешь, на что опираться; назвал слабые — знаешь, что ограничивать. И то и другое идёт в план улучшений.', uk: 'Назвав сильні сторони — знаєш, на що спиратися; назвав слабкі — знаєш, що обмежувати. І те, й інше йде в план покращень.' },
      },
      {
        id: 'pos.bestworst',
        label: { en: 'Which trades made you the most and lost you the most? Note the asset and the trade style.', ru: 'Какие сделки принесли больше всего прибыли и больше всего убытка? Отметь актив и стиль сделки.', uk: 'Які угоди принесли найбільше прибутку та найбільше збитку? Познач актив і стиль угоди.' },
        help: { en: 'Your biggest winners and losers reveal where money is really made and lost — usually a small set of assets or setups.', ru: 'Самые крупные плюсы и минусы показывают, где реально делаются и теряются деньги — обычно это узкий набор активов или сетапов.', uk: 'Найбільші плюси та мінуси показують, де реально робляться й втрачаються гроші — зазвичай це вузький набір активів чи сетапів.' },
      },
      {
        id: 'pos.common',
        label: { en: 'What do your winning trades have in common, and what do your losing trades share? (Style, plan, targets)', ru: 'Что общего у твоих прибыльных сделок и что объединяет убыточные? (Стиль, план, цели)', uk: 'Що спільного в твоїх прибуткових угод і що об’єднує збиткові? (Стиль, план, цілі)' },
        help: { en: 'Patterns across wins and losses turn luck into a checklist — do more of what wins, screen out what loses.', ru: 'Паттерны среди плюсов и минусов превращают удачу в чек-лист: делай больше того, что выигрывает, и отсеивай то, что проигрывает.', uk: 'Патерни серед плюсів і мінусів перетворюють удачу на чек-лист: роби більше того, що виграє, і відсіюй те, що програє.' },
      },
      {
        id: 'pos.core',
        label: { en: 'Where did most of your profit actually come from — which setup, asset or condition?', ru: 'Откуда реально пришла основная часть прибыли — какой сетап, актив или условие?', uk: 'Звідки реально прийшла основна частина прибутку — який сетап, актив чи умова?' },
        help: { en: 'Most edge comes from a few sources. Knowing your core earner tells you what to protect and scale.', ru: 'Основной эдж обычно дают пара источников. Зная своего главного кормильца, понимаешь, что защищать и масштабировать.', uk: 'Основний едж зазвичай дають кілька джерел. Знаючи свого головного годувальника, розумієш, що захищати й масштабувати.' },
      },
      {
        id: 'pos.mistakes',
        label: { en: 'What mistakes did you make, and how much did they cost you?', ru: 'Какие ошибки ты допустил и во сколько они тебе обошлись?', uk: 'Яких помилок ти припустився і у скільки вони тобі обійшлися?' },
        help: { en: 'Putting a price on mistakes makes them concrete — and shows which ones are worth eliminating first.', ru: 'Когда у ошибки есть цена, она становится конкретной — и видно, какие устранять в первую очередь.', uk: 'Коли в помилки є ціна, вона стає конкретною — і видно, які усувати насамперед.' },
        metrics: ['mistakes'],
      },
      {
        id: 'pos.behaviour',
        label: { en: 'What behavioural habits showed up in how you traded — good and bad?', ru: 'Какие поведенческие привычки проявились в том, как ты торговал — хорошие и плохие?', uk: 'Які поведінкові звички проявилися в тому, як ти торгував — хороші та погані?' },
        help: { en: 'Behaviour is the bridge between plan and result. Spotting habits early lets you reinforce the good and interrupt the costly ones.', ru: 'Поведение — мост между планом и результатом. Замечая привычки рано, ты закрепляешь хорошие и пресекаешь дорогие.', uk: 'Поведінка — міст між планом і результатом. Помічаючи звички рано, ти закріплюєш хороші та припиняєш дорогі.' },
      },
    ],
  },
  {
    id: 'psychology',
    title: { en: 'Psychological analysis', ru: 'Психологический анализ', uk: 'Психологічний аналіз' },
    questions: [
      {
        id: 'psy.patterns',
        label: { en: 'What recurring emotional patterns or errors do you notice? (e.g. sizing up after a loss, moving your stop)', ru: 'Какие повторяющиеся эмоциональные паттерны или ошибки ты замечаешь? (например: увеличиваешь риск после убытка, двигаешь стоп)', uk: 'Які повторювані емоційні патерни чи помилки ти помічаєш? (наприклад: збільшуєш ризик після збитку, рухаєш стоп)' },
        help: { en: 'Recurring psychological errors are usually the real cost in trading. Naming the pattern is the first step to breaking it.', ru: 'Повторяющиеся психологические ошибки обычно и есть главная цена в трейдинге. Назвать паттерн — первый шаг, чтобы его сломать.', uk: 'Повторювані психологічні помилки зазвичай і є головна ціна в трейдингу. Назвати патерн — перший крок, щоб його зламати.' },
        metrics: ['mistakes'],
      },
      {
        id: 'psy.cost',
        label: { en: 'How much did these emotional mistakes cost you — in money and in missed opportunities?', ru: 'Во сколько обошлись эти эмоциональные ошибки — в деньгах и в упущенных возможностях?', uk: 'У скільки обійшлися ці емоційні помилки — у грошах та в упущених можливостях?' },
        help: { en: 'Quantifying the cost of tilt makes it impossible to ignore and easy to prioritise.', ru: 'Когда видишь цену тильта в цифрах, его уже не игнорируешь и понимаешь, в какой приоритет его ставить.', uk: 'Коли бачиш ціну тільту в цифрах, його вже не ігноруєш і розумієш, у який пріоритет його ставити.' },
      },
      {
        id: 'psy.equity',
        label: { en: 'Do your emotions track your equity curve? (e.g. revenge after a dip, over-confidence after a run)', ru: 'Совпадают ли твои эмоции с кривой капитала? (например: отыгрыш после провала, самоуверенность после разгона)', uk: 'Чи збігаються твої емоції з кривою капіталу? (наприклад: відіграш після провалу, самовпевненість після розгону)' },
        help: { en: 'Equity-linked emotion is a classic leak: you size up at the top and panic at the bottom. Spotting it protects the curve.', ru: 'Эмоции, привязанные к капиталу, — классическая утечка: раздуваешь риск на вершине и паникуешь на дне. Заметив это, защищаешь кривую.', uk: 'Емоції, прив’язані до капіталу, — класична витік: роздуваєш ризик на вершині та панікуєш на дні. Помітивши це, захищаєш криву.' },
      },
      {
        id: 'psy.positions',
        label: { en: 'Inside individual trades, how did you feel and act? (Doubt, fear, hesitation, holding too long)', ru: 'Внутри отдельных сделок — что ты чувствовал и как себя вёл? (Сомнения, страх, нерешительность, передерживание)', uk: 'Усередині окремих угод — що ти відчував і як поводився? (Сумніви, страх, нерішучість, передержування)' },
        help: { en: 'In-trade behaviour decides whether a good plan survives contact. Recurring fear or doubt points to rules you don’t fully trust.', ru: 'Поведение внутри сделки решает, выживет ли хороший план на практике. Если постоянно боишься или сомневаешься — значит, не до конца доверяешь своим правилам.', uk: 'Поведінка всередині угоди вирішує, чи виживе хороший план на практиці. Якщо постійно боїшся або сумніваєшся — отже, не до кінця довіряєш своїм правилам.' },
      },
    ],
  },
  {
    id: 'plans',
    title: { en: 'Trading plan analysis', ru: 'Анализ торговых планов', uk: 'Аналіз торгових планів' },
    questions: [
      {
        id: 'plan.pct',
        label: { en: 'What share of your trades actually followed your trading plan? Why that number?', ru: 'Какая доля сделок реально шла по твоему торговому плану? Почему именно столько?', uk: 'Яка частка угод реально йшла за твоїм торговим планом? Чому саме стільки?' },
        help: { en: 'Plan-followed rate measures discipline. Low adherence means your results reflect improvisation, not your strategy.', ru: 'Доля соблюдённых планов измеряет дисциплину. Низкая — значит результат отражает импровизацию, а не твою стратегию.', uk: 'Частка дотриманих планів вимірює дисципліну. Низька — отже, результат відображає імпровізацію, а не твою стратегію.' },
        metrics: ['planFollowed'],
      },
      {
        id: 'plan.errors',
        label: { en: 'Were there real flaws in the plans themselves — not just in execution? Which ones?', ru: 'Были ли реальные изъяны в самих планах — а не только в исполнении? Какие?', uk: 'Чи були реальні вади в самих планах — а не лише у виконанні? Які?' },
        help: { en: 'Separating bad plans from bad execution tells you whether to fix your strategy or your discipline.', ru: 'Разделяя плохой план и плохое исполнение, понимаешь, что чинить — стратегию или дисциплину.', uk: 'Розділяючи поганий план і погане виконання, розумієш, що виправляти — стратегію чи дисципліну.' },
      },
      {
        id: 'plan.improve',
        label: { en: 'How could you build better trading plans, or raise their quality?', ru: 'Как делать торговые планы лучше или поднять их качество?', uk: 'Як робити торгові плани кращими або підняти їхню якість?' },
        help: { en: 'Better plans mean clearer entries, exits and invalidation — fewer in-the-moment decisions where emotion creeps in.', ru: 'Лучшие планы — это чётче входы, выходы и инвалидация: меньше решений в моменте, куда лезут эмоции.', uk: 'Кращі плани — це чіткіші входи, виходи та інвалідація: менше рішень у моменті, куди лізуть емоції.' },
      },
    ],
  },
  {
    id: 'conclusions',
    title: { en: 'Strategy & conclusions', ru: 'Стратегия и выводы', uk: 'Стратегія та висновки' },
    optional: true,
    questions: [
      {
        id: 'con.income',
        label: { en: 'What drives most of your income, and could you safely scale up the risk on it?', ru: 'Что даёт большую часть дохода и можно ли безопасно увеличить там риск?', uk: 'Що дає більшу частину доходу і чи можна безпечно збільшити там ризик?' },
        help: { en: 'Scaling only makes sense on a proven, stable source of edge — not on everything at once.', ru: 'Масштабировать имеет смысл только проверенный, стабильный источник эджа — а не всё сразу.', uk: 'Масштабувати має сенс лише перевірене, стабільне джерело еджу — а не все одразу.' },
      },
      {
        id: 'con.loses',
        label: { en: 'In what specific conditions does the strategy reliably lose money?', ru: 'В каких конкретных условиях стратегия стабильно теряет деньги?', uk: 'За яких конкретних умов стратегія стабільно втрачає гроші?' },
        help: { en: 'Knowing where you lose is as valuable as knowing where you win — it tells you when not to trade.', ru: 'Знать, где теряешь, не менее ценно, чем где зарабатываешь — это подсказывает, когда не торговать.', uk: 'Знати, де втрачаєш, не менш цінно, ніж де заробляєш — це підказує, коли не торгувати.' },
      },
      {
        id: 'con.market',
        label: { en: 'How well does the strategy fit the current market regime?', ru: 'Насколько стратегия подходит текущему режиму рынка?', uk: 'Наскільки стратегія підходить поточному режиму ринку?' },
        help: { en: 'Edges are regime-dependent. A trend strategy bleeds in chop — match the tool to the conditions.', ru: 'Эджи зависят от режима рынка. Трендовая стратегия сливает во флэте — подбирай инструмент под условия.', uk: 'Еджі залежать від режиму ринку. Трендова стратегія зливає у флеті — підбирай інструмент під умови.' },
      },
      {
        id: 'con.sw',
        label: { en: 'Overall, what are this strategy’s core strengths and weaknesses?', ru: 'В целом — какие у этой стратегии ключевые сильные и слабые стороны?', uk: 'Загалом — які в цієї стратегії ключові сильні та слабкі сторони?' },
        help: { en: 'A high-level strengths/weaknesses summary frames every change you make next period.', ru: 'Сводка сильных/слабых сторон на верхнем уровне задаёт рамку для всех изменений на следующий период.', uk: 'Зведення сильних/слабких сторін на верхньому рівні задає рамку для всіх змін на наступний період.' },
      },
      {
        id: 'con.changes',
        label: { en: 'What will you change next period, and what outcome are you aiming for with each change?', ru: 'Что ты изменишь в следующем периоде и какого результата хочешь добиться каждым изменением?', uk: 'Що ти зміниш наступного періоду і якого результату хочеш досягти кожною зміною?' },
        help: { en: 'Changes without a target are just tinkering. Pairing each with a goal lets you check next period whether it worked.', ru: 'Изменения без цели — просто ковыряние. Когда у каждого есть цель, в следующем периоде можно проверить, сработало ли.', uk: 'Зміни без мети — просто колупання. Коли в кожної є мета, наступного періоду можна перевірити, чи спрацювало.' },
      },
    ],
  },
  {
    id: 'improvement',
    title: { en: 'Improvement plan', ru: 'План по улучшению', uk: 'План покращення' },
    intro: {
      en: 'Turn the analysis into concrete actions, then build one fix from Problem to KPI.',
      ru: 'Преврати анализ в конкретные действия, затем собери одно исправление по цепочке Проблема → KPI.',
      uk: 'Перетвори аналіз на конкретні дії, потім збери одне виправлення за ланцюжком Проблема → KPI.',
    },
    questions: [
      {
        id: 'imp.remove',
        label: { en: 'What will you remove or limit — the leaks and low-quality habits?', ru: 'Что ты уберёшь или ограничишь — утечки и слабые привычки?', uk: 'Що ти прибереш або обмежиш — витоки та слабкі звички?' },
        help: { en: 'Cutting what costs you is usually faster than adding something new. Start with the biggest, clearest leak.', ru: 'Убрать то, что стоит денег, обычно быстрее, чем добавлять новое. Начни с самой крупной и явной утечки.', uk: 'Прибрати те, що коштує грошей, зазвичай швидше, ніж додавати нове. Почни з найбільшого та найочевиднішого витоку.' },
      },
      {
        id: 'imp.boost',
        label: { en: 'What will you strengthen — what already works that you can do more of?', ru: 'Что ты усилишь — что уже работает и чего можно делать больше?', uk: 'Що ти посилиш — що вже працює і чого можна робити більше?' },
        help: { en: 'Doubling down on a proven strength is often the highest-return change you can make.', ru: 'Усилить проверенную сильную сторону — часто изменение с самой высокой отдачей.', uk: 'Посилити перевірену сильну сторону — часто зміна з найвищою віддачею.' },
      },
      {
        id: 'imp.focus',
        label: { en: 'What’s the single biggest thing to focus on next period?', ru: 'Что — самое главное, на чём сфокусироваться в следующем периоде?', uk: 'Що — найголовніше, на чому сфокусуватися наступного періоду?' },
        help: { en: 'One clear focus beats ten vague intentions. Pick the change with the most impact on your bottom line.', ru: 'Один чёткий фокус лучше десяти размытых намерений. Выбери изменение с наибольшим влиянием на итог.', uk: 'Один чіткий фокус кращий за десять розмитих намірів. Обери зміну з найбільшим впливом на підсумок.' },
      },
      {
        id: 'imp.problem',
        label: { en: 'Problem — the one issue you’re solving', ru: 'Проблема — одна задача, которую решаешь', uk: 'Проблема — одне завдання, яке вирішуєш' },
        help: { en: 'State a single, specific problem from the analysis above (e.g. “I oversize after losses”).', ru: 'Сформулируй одну конкретную проблему из анализа выше (например: «раздуваю риск после убытков»).', uk: 'Сформулюй одну конкретну проблему з аналізу вище (наприклад: «роздуваю ризик після збитків»).' },
      },
      {
        id: 'imp.data',
        label: { en: 'Data — the evidence it’s real', ru: 'Данные — доказательство, что она реальна', uk: 'Дані — доказ, що вона реальна' },
        help: { en: 'The numbers or examples that prove the problem exists — so you fix a fact, not a feeling.', ru: 'Цифры или примеры, доказывающие, что проблема есть — чтобы чинить факт, а не ощущение.', uk: 'Цифри чи приклади, що доводять існування проблеми — щоб виправляти факт, а не відчуття.' },
      },
      {
        id: 'imp.cause',
        label: { en: 'Cause — why it happens', ru: 'Причина — почему это происходит', uk: 'Причина — чому це відбувається' },
        help: { en: 'The root reason behind the problem. Fixing the cause, not the symptom, is what changes results.', ru: 'Корневая причина проблемы. Чинить причину, а не симптом — вот что реально меняет результат.', uk: 'Коренева причина проблеми. Виправляти причину, а не симптом — ось що реально змінює результат.' },
      },
      {
        id: 'imp.solution',
        label: { en: 'Solution — the concrete fix or rule', ru: 'Решение — конкретное исправление или правило', uk: 'Рішення — конкретне виправлення або правило' },
        help: { en: 'A specific, doable rule that removes the cause. Make it something you can follow tomorrow.', ru: 'Конкретное выполнимое правило, убирающее причину. Такое, чтобы можно было начать завтра.', uk: 'Конкретне здійсненне правило, що усуває причину. Таке, щоб можна було почати завтра.' },
      },
      {
        id: 'imp.kpi',
        label: { en: 'KPI — how you’ll measure it worked', ru: 'KPI — как измеришь, что сработало', uk: 'KPI — як виміряєш, що спрацювало' },
        help: { en: 'A measurable target to check next period (e.g. “plan-followed rate above 90%”). Without it you can’t tell if the fix worked.', ru: 'Измеримая цель для проверки в следующем периоде (например: «доля соблюдённых планов выше 90%»). Без неё не понять, сработало ли.', uk: 'Вимірна ціль для перевірки наступного періоду (наприклад: «частка дотриманих планів вище 90%»). Без неї не зрозуміти, чи спрацювало.' },
      },
    ],
  },
]

export const PDCSK_IDS = ['imp.problem', 'imp.data', 'imp.cause', 'imp.solution', 'imp.kpi']

export function isStageComplete(stage: ReviewStage, answers: Record<string, string>): boolean {
  if (stage.optional) return true
  return stage.questions.every((q) => (answers[q.id] ?? '').trim().length > 0)
}

export function reviewProgress(answers: Record<string, string>): number {
  const required = STAGES.flatMap((s) => (s.optional ? [] : s.questions))
  if (required.length === 0) return 0
  const done = required.filter((q) => (answers[q.id] ?? '').trim().length > 0).length
  return done / required.length
}
