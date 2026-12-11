import type { Account } from './accounts'
import type { Trade, TradeResult, TradeScreenshot, TradeSession, TradeSide } from './trades'
import type { BacktestSet, BacktestTrade } from './backtests'
import { periodRange, type PlanShot, type TradingPlan } from './tradingPlans'
import type { EconEvent } from "../desktop/calendar"
import type { SystemCard } from './systemCards'

export const DEMO_MODE =
  import.meta.env.DEV && (import.meta.env.VITE_AUTH_BYPASS === 'true' ||
    (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('flow-preview') === 'capture'))

const DEMO_CAPITAL = 10000

function mulberry32(seed: number): () => number {
  let a = seed
  return function () {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const pad = (n: number) => String(n).padStart(2, '0')
const dateKey = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

const NOW = new Date()
const daysAgo = (n: number) => {
  const d = new Date(NOW)
  d.setDate(NOW.getDate() - n)
  d.setHours(0, 0, 0, 0)
  return d
}

export function buildDemoAccounts(): Account[] {
  return [
    {
      id: 'demo-main',
      name: 'Main',
      status: 'live',
      capital: DEMO_CAPITAL,
      payouts: [
        {
          id: 'demo-payout-1',
          amount: 1500,
          date: dateKey(daysAgo(18)),
          note: 'Вывод прибыли',
        },
      ],
      createdAt: daysAgo(120).getTime(),
    },
    {
      id: 'demo-prop',
      name: 'Prop · Phase 1',
      status: 'in-progress',
      capital: DEMO_CAPITAL,
      payouts: [],
      createdAt: daysAgo(40).getTime(),
    },
    {
      id: 'demo-funded',
      name: 'Prop · Funded',
      status: 'funded',
      capital: DEMO_CAPITAL,
      payouts: [
        {
          id: 'demo-payout-2',
          amount: 850,
          date: dateKey(daysAgo(9)),
          note: 'Первая выплата',
        },
      ],
      createdAt: daysAgo(60).getTime(),
    },
  ]
}

export const DEMO_ACCOUNTS: Account[] = DEMO_MODE ? buildDemoAccounts() : []

interface Instrument {
  symbol: string
  price: number
  stop: number
  digits: number
}
const INSTRUMENTS: Instrument[] = [
  { symbol: 'EURUSD', price: 1.085, stop: 0.0028, digits: 5 },
  { symbol: 'GBPUSD', price: 1.27, stop: 0.0038, digits: 5 },
  { symbol: 'USDJPY', price: 156.5, stop: 0.32, digits: 3 },
  { symbol: 'XAUUSD', price: 2350, stop: 7.5, digits: 2 },
  { symbol: 'BTCUSD', price: 64000, stop: 650, digits: 1 },
  { symbol: 'ETHUSD', price: 3400, stop: 42, digits: 1 },
  { symbol: 'US30', price: 39000, stop: 110, digits: 1 },
  { symbol: 'NAS100', price: 18500, stop: 85, digits: 1 },
]

const SETUPS = [
  'Breakout',
  'Pullback',
  'Order Block',
  'FVG',
  'Trend continuation',
  'Liquidity sweep',
  'Range reversal',
]

const NOTES = [
  'Чёткий вход по плану, держал до цели.',
  'Поторопился со входом — стоило дождаться ретеста.',
  'Новостной спайк, повышенная волатильность.',
  'Перенёс стоп в безубыток слишком рано.',
  'Идеальная отработка сетапа.',
  'Эмоциональный вход после серии лоссов.',
]

const TAGS = ['A+', 'news', 'scalp', 'swing', 'revenge', 'plan']

const SESSIONS: TradeSession[] = ['london', 'ny', 'ny', 'london', 'asia', 'ny', 'frankfurt', 'asia', 'off']

/**
 * A deterministic tape keeps the demo account believable across reloads.
 * It deliberately alternates expansion, drawdown and recovery regimes instead
 * of producing the nearly monotonic equity curve that random high-R winners did.
 */
const DEMO_TRADE_TAPE: readonly {
  result: TradeResult
  rr: number
  riskPct: number
}[] = [
  { result: 'win',  rr: 1.10, riskPct: 0.80 },
  { result: 'lose', rr: 1.80, riskPct: 1.00 },
  { result: 'win',  rr: 1.45, riskPct: 1.10 },
  { result: 'lose', rr: 2.05, riskPct: 1.30 },
  { result: 'win',  rr: 2.10, riskPct: 0.75 },
  { result: 'lose', rr: 1.55, riskPct: 0.90 },
  { result: 'lose', rr: 2.30, riskPct: 1.20 },
  { result: 'win',  rr: 1.65, riskPct: 1.15 },
  { result: 'be',   rr: 1.90, riskPct: 0.85 },
  { result: 'lose', rr: 1.60, riskPct: 1.45 },
  { result: 'win',  rr: 2.35, riskPct: 0.95 },
  { result: 'win',  rr: 0.95, riskPct: 1.10 },
  { result: 'lose', rr: 1.75, riskPct: 1.55 },
  { result: 'lose', rr: 2.10, riskPct: 1.00 },
  { result: 'win',  rr: 1.70, riskPct: 1.25 },
  { result: 'win',  rr: 1.85, riskPct: 0.90 },
  { result: 'lose', rr: 2.40, riskPct: 1.60 },
  { result: 'win',  rr: 1.15, riskPct: 0.80 },
  { result: 'lose', rr: 1.70, riskPct: 1.10 },
  { result: 'win',  rr: 2.20, riskPct: 1.30 },
  { result: 'lose', rr: 1.45, riskPct: 1.15 },
  { result: 'lose', rr: 1.95, riskPct: 1.50 },
  { result: 'lose', rr: 2.25, riskPct: 1.25 },
  { result: 'win',  rr: 2.55, riskPct: 1.00 },
  { result: 'win',  rr: 1.30, riskPct: 0.80 },
  { result: 'lose', rr: 1.65, riskPct: 1.35 },
  { result: 'win',  rr: 1.75, riskPct: 1.20 },
  { result: 'lose', rr: 2.00, riskPct: 0.95 },
  { result: 'win',  rr: 1.05, riskPct: 1.40 },
  { result: 'lose', rr: 1.85, riskPct: 1.10 },
  { result: 'win',  rr: 1.95, riskPct: 0.90 },
  { result: 'be',   rr: 1.55, riskPct: 1.00 },
  { result: 'lose', rr: 2.15, riskPct: 1.55 },
  { result: 'win',  rr: 1.60, riskPct: 1.15 },
  { result: 'lose', rr: 1.75, riskPct: 1.35 },
  { result: 'win',  rr: 2.05, riskPct: 1.00 },
]

function round(value: number, digits: number): number {
  const f = 10 ** digits
  return Math.round(value * f) / f
}

const SHOT_CAPTIONS = [
  'HTF context — daily order block tap',
  '1m confirmation: CHoCH + FVG retest',
  'Entry & stop placement',
  'Result after TP / management',
]

function mockShot(seed: number, symbol: string, idx: number, up: boolean, caption: string): TradeScreenshot {
  const c = up ? '#4fd98a' : '#ff6b6b'
  let candles = ''
  let y = 360
  for (let x = 0; x < 36; x++) {
    const dir = Math.sin(seed + x * 0.7) > 0 ? 1 : -1
    const body = 10 + ((seed * (x + 3)) % 40)
    y = Math.max(120, Math.min(560, y - dir * (8 + (x % 5) * 6)))
    const col = dir > 0 ? '#4fd98a' : '#ff6b6b'
    candles += `<rect x="${60 + x * 30}" y="${y}" width="14" height="${body}" rx="2" fill="${col}" opacity="0.9"/>`
  }
  let grid = ''
  for (let g = 1; g < 6; g++) grid += `<line x1="0" y1="${g * 116}" x2="1200" y2="${g * 116}" stroke="#ffffff" opacity="0.05"/>`
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="700">` +
    `<rect width="1200" height="700" fill="#12161c"/>` +
    `<rect x="1" y="1" width="1198" height="698" fill="none" stroke="#2a3038"/>` +
    grid +
    candles +
    `<line x1="0" y1="${y - 6}" x2="1200" y2="${y - 6}" stroke="${c}" stroke-dasharray="6 6" opacity="0.6"/>` +
    `<text x="40" y="64" fill="#fafafa" font-family="monospace" font-size="40" font-weight="700">${symbol}</text>` +
    `<text x="40" y="660" fill="#8a8a8a" font-family="sans-serif" font-size="26">${caption}</text>` +
    `</svg>`
  const meta: { kind: TradeScreenshot['kind']; tf: string }[] = [
    { kind: 'htf', tf: '4h' },
    { kind: 'ltf', tf: '15m' },
    { kind: 'entry', tf: '5m' },
    { kind: 'result', tf: '5m' },
  ]
  const m = meta[(idx - 1) % meta.length]
  return {
    id: `demo-shot-${seed}-${idx}`,
    url: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`,
    caption,
    kind: m.kind,
    timeframe: m.tf,
  }
}

function generateTrades(accounts: Account[]): Trade[] {
  const rnd = mulberry32(20260527)
  const pick = <T,>(arr: T[]): T => arr[Math.floor(rnd() * arr.length)]
  const trades: Trade[] = []
  const accountTradeCount = new Map<string, number>()
  let made = 0
  const LIMIT = 56

  for (let back = 80; back >= 0 && made < LIMIT; back--) {
    const d = daysAgo(back)
    const dow = d.getDay()
    if ((dow === 0 || dow === 6) && rnd() > 0.12) continue
    const n = rnd() < 0.28 ? 0 : rnd() < 0.72 ? 1 : 2

    for (let k = 0; k < n && made < LIMIT; k++) {
      made++
      const inst = pick(INSTRUMENTS)
      const side: TradeSide = rnd() < 0.55 ? 'long' : 'short'
      const dir = side === 'long' ? 1 : -1
      const accRoll = rnd()
      const acc =
        accRoll < 0.6 ? accounts[0] : accRoll < 0.85 ? accounts[1] : accounts[2]
      const accountIndex = accounts.indexOf(acc)
      const accountTradeIndex = accountTradeCount.get(acc.id) ?? 0
      accountTradeCount.set(acc.id, accountTradeIndex + 1)
      const tapeIndex = (accountTradeIndex + accountIndex * 9) % DEMO_TRADE_TAPE.length
      const tape = DEMO_TRADE_TAPE[tapeIndex]
      const riskPct = round(Math.max(0.5, tape.riskPct + (rnd() - 0.5) * 0.12), 2)
      const riskAmount = acc.capital * (riskPct / 100)

      const stopDist = inst.stop * (0.7 + rnd() * 0.8)
      const size = round(riskAmount / stopDist, 4)
      const entry = round(inst.price * (1 + (rnd() - 0.5) * 0.012), inst.digits)
      const stop = round(entry - dir * stopDist, inst.digits)

      const result = tape.result
      const rr = tape.rr
      let exit: number
      if (result === 'be') {
        exit = entry
      } else if (result === 'win') {
        exit = round(entry + dir * rr * stopDist, inst.digits)
      } else {
        exit = round(entry - dir * stopDist, inst.digits)
      }

      const takeProfit = round(entry + dir * rr * stopDist, inst.digits)
      const isOpen = back <= 3 && rnd() < 0.2
      // ~18% of closed trades are swing positions held a few days (multi-day).
      const swingDays = !isOpen && rnd() < 0.18 ? 1 + Math.floor(rnd() * 6) : 0
      const createdAt = d.getTime() + Math.floor((6 + rnd() * 14) * 3_600_000)

      const entryDate = new Date(createdAt)
      const entryTime = `${pad(entryDate.getHours())}:${pad(entryDate.getMinutes())}`
      const holdMin = 15 + Math.floor(rnd() * 345)
      const exitDate = new Date(createdAt + holdMin * 60_000)
      const exitTime = isOpen ? null : `${pad(exitDate.getHours())}:${pad(exitDate.getMinutes())}`

      const notes = rnd() < 0.4 ? pick(NOTES) : ''
      const tags = rnd() < 0.45 ? [pick(TAGS)] : []
      const favourite = rnd() < 0.15

      const isUp = side === 'long'
      const shotCount = rnd() < 0.45 ? (rnd() < 0.5 ? 3 : 2) : 0
      const screenshots: TradeScreenshot[] = Array.from({ length: shotCount }, (_, k) =>
        mockShot(made * 7 + k, inst.symbol, k + 1, isUp, SHOT_CAPTIONS[k % SHOT_CAPTIONS.length]),
      )

      trades.push({
        id: `demo-trade-${made}`,
        createdAt,
        date: dateKey(d),
        exitDate: swingDays > 0 ? dateKey(daysAgo(Math.max(0, back - swingDays))) : null,
        accountId: acc.id,
        symbol: inst.symbol,
        side,
        entryTime,
        exitTime,
        entry,
        exit: isOpen ? null : exit,
        stop,
        takeProfit,
        size,
        rr,
        riskPct,
        setup: pick(SETUPS),
        notes,
        status: isOpen ? 'open' : 'closed',
        result: isOpen ? null : result,
        session: pick(SESSIONS),
        screenshots,
        tags,
        favourite,
      })
    }
  }

  return trades
}

/* ── Trading plans (demo) ── week + month covering "now", plus a reviewed past
   week, so every plan state is visible: active, upcoming totals, done. Each plan
   is written for one asset and carries a top-down analysis. */
const WEEK_NOW = periodRange('week', NOW)
const MONTH_NOW = periodRange('month', NOW)
const WEEK_PAST = periodRange('week', daysAgo(7))

function planShot(seed: number, symbol: string, idx: number, up: boolean, tf: string, note: string): PlanShot {
  return {
    id: `demo-pshot-${symbol}-${seed}-${idx}`,
    url: mockShot(seed, symbol, idx, up, `${symbol} · ${tf}`).url,
    timeframe: tf,
    caption: note,
  }
}

export function buildDemoTradingPlans(): TradingPlan[] {
  return [
    {
      id: 'demo-plan-week',
      createdAt: daysAgo(2).getTime(),
      period: 'week',
      dateFrom: WEEK_NOW.from,
      dateTo: WEEK_NOW.to,
      title: 'NY momentum week',
      symbol: 'BTCUSD',
      narrative: 'bullish',
      context:
        'Weekly closed above the range high on rising volume. Buying pullbacks into the breakout level; the idea dies below 61 200.',
      tda: [
        planShot(11, 'BTCUSD', 1, true, '1W', 'Range of the last five weeks broken to the upside. The close is at the high — sellers never showed up.'),
        planShot(12, 'BTCUSD', 2, true, '1D', 'Higher highs, higher lows. 63 400 is the level that flipped from resistance to support; that is where I want price back.'),
        planShot(13, 'BTCUSD', 3, true, '4h', 'Impulse up, then a shallow correction. No lower low yet, so the impulse is still intact.'),
        planShot(14, 'BTCUSD', 4, false, '15m', 'Waiting for a sweep of the Asian low into the 4h zone — that is the trigger, not the level itself.'),
      ],
      updates: [
        {
          id: 'demo-upd-1',
          createdAt: daysAgo(1).getTime() + 13 * 3_600_000,
          narrative: null,
          note: 'Pullback arrived and held 63 400 to the tick. Took the long on the 15m sweep, moved the stop to break-even after the first target. Nothing about the weekly picture changed.',
          shots: [
            planShot(21, 'BTCUSD', 1, true, '4h', 'The level held. This is the retest I drew on Monday.'),
          ],
        },
      ],
      setups: ['Breakout + retest', 'Liquidity sweep'],
      maxRiskPct: 3,
      maxTrades: 5,
      notes: 'No entries during the CPI hour. Half size after two red trades in a day.',
      review: '',
    },
    {
      id: 'demo-plan-month',
      createdAt: new Date(NOW.getFullYear(), NOW.getMonth(), 1).getTime(),
      period: 'month',
      dateFrom: MONTH_NOW.from,
      dateTo: MONTH_NOW.to,
      title: 'Summer range, London-NY overlap only',
      symbol: 'EURUSD',
      narrative: 'neutral',
      context:
        'Summer liquidity: keep expectations low. The pair has spent three weeks between 1.0790 and 1.0910 — trade the edges, never the middle.',
      tda: [
        planShot(31, 'EURUSD', 1, false, '1D', 'A range, not a trend. Both edges have been tested twice and held.'),
        planShot(32, 'EURUSD', 2, true, '1h', 'Inside the range the moves are 20-30 pips. Only the overlap session gives enough room to be worth the risk.'),
      ],
      updates: [],
      setups: ['Range fade', 'Trend pullback'],
      maxRiskPct: 10,
      maxTrades: 20,
      notes: '',
      review: '',
    },
    {
      id: 'demo-plan-lastweek',
      createdAt: daysAgo(9).getTime(),
      period: 'week',
      dateFrom: WEEK_PAST.from,
      dateTo: WEEK_PAST.to,
      title: 'Post-NFP week',
      symbol: 'XAUUSD',
      /* Opened bearish; the last update below flipped it to neutral. */
      narrative: 'neutral',
      context: 'Fade the NFP overreaction on Monday, then follow the weekly bias down on pullbacks.',
      tda: [
        planShot(41, 'XAUUSD', 1, false, '1D', 'Rejected the highs three sessions in a row. Sellers are defending 2 370.'),
        planShot(42, 'XAUUSD', 2, false, '1h', 'The NFP spike swept the highs and closed back inside. Classic overreaction to fade.'),
      ],
      updates: [
        {
          id: 'demo-upd-2',
          createdAt: daysAgo(8).getTime() + 15 * 3_600_000,
          narrative: null,
          note: 'The Monday fade worked. Holding the short, stop above the spike high.',
          shots: [],
        },
        {
          id: 'demo-upd-3',
          createdAt: daysAgo(6).getTime() + 10 * 3_600_000,
          narrative: 'neutral',
          note: 'Price reclaimed 2 370 and held it on the retest. My bearish read is wrong for now — flat until the daily gives a fresh signal.',
          shots: [
            planShot(43, 'XAUUSD', 1, true, '1D', 'The level I sold against is now support. That invalidates the idea, so I stand aside.'),
          ],
        },
      ],
      setups: ['Trend pullback'],
      maxRiskPct: 3,
      maxTrades: 5,
      notes: '',
      review:
        'Took 3 of 5 planned trades, skipped two on missing confirmation — right call both times. Risk stayed under limit; the loss came from holding the bearish idea one session too long.',
    },
  ]
}

export const DEMO_TRADING_PLANS: TradingPlan[] = DEMO_MODE ? buildDemoTradingPlans() : []

/* Tag generated trades with the demo plans and add a few planned-but-skipped
   entries near today, so the plan pages and the journal show the full picture.
   A plan covers one asset, so a trade only joins a plan on a symbol match. */
const DEMO_PLAN_MATCH: { id: string; symbol: string; from: string; to: string }[] = [
  { id: 'demo-plan-week', symbol: 'BTCUSD', from: WEEK_NOW.from, to: WEEK_NOW.to },
  { id: 'demo-plan-lastweek', symbol: 'XAUUSD', from: WEEK_PAST.from, to: WEEK_PAST.to },
  { id: 'demo-plan-month', symbol: 'EURUSD', from: MONTH_NOW.from, to: MONTH_NOW.to },
]

function applyDemoPlanning(trades: Trade[]): Trade[] {
  for (const t of trades) {
    const p = DEMO_PLAN_MATCH.find((m) => m.symbol === t.symbol && t.date >= m.from && t.date <= m.to)
    if (p) t.planId = p.id
  }
  const mkSkip = (
    n: number,
    symbol: string,
    side: TradeSide,
    reason: string,
    d: Date,
    entry: number,
    stop: number,
    rr: number,
    session: TradeSession,
    planId: string,
  ): Trade => ({
    id: `demo-skip-${n}`,
    createdAt: d.getTime() + 11 * 3_600_000,
    date: dateKey(d),
    exitDate: null,
    accountId: 'demo-main',
    symbol,
    side,
    entryTime: '10:30',
    exitTime: null,
    entry,
    exit: null,
    stop,
    takeProfit: null,
    size: null,
    rr,
    riskPct: 1,
    setup: 'Breakout + retest',
    notes: '',
    status: 'skipped',
    result: null,
    session,
    screenshots: [],
    tags: [],
    favourite: false,
    planId,
    skipReason: reason,
  })
  /* The active plan needs trades of its own asset, and the generator rarely puts
     BTCUSD inside the current week — so plant them. */
  const mkTaken = (
    n: number,
    d: Date,
    entry: number,
    stop: number,
    exit: number,
    rr: number,
    result: TradeResult,
    session: TradeSession,
  ): Trade => ({
    id: `demo-plan-trade-${n}`,
    createdAt: d.getTime() + 12 * 3_600_000,
    date: dateKey(d),
    exitDate: dateKey(d),
    accountId: 'demo-main',
    symbol: 'BTCUSD',
    side: 'long',
    entryTime: '12:05',
    exitTime: '15:40',
    entry,
    exit,
    stop,
    takeProfit: null,
    size: null,
    rr,
    riskPct: 1,
    setup: 'Breakout + retest',
    notes: '',
    status: 'closed',
    result,
    session,
    screenshots: [],
    tags: [],
    favourite: false,
    planId: 'demo-plan-week',
    skipReason: null,
  })
  trades.push(
    mkTaken(1, daysAgo(3), 63400, 62900, 64700, 2.6, 'win', 'ny'),
    mkTaken(2, daysAgo(1), 64100, 63550, 63550, 2.2, 'lose', 'london'),
    mkSkip(1, 'EURUSD', 'short', 'No confirmation', daysAgo(1), 1.082, 1.0845, 2.1, 'london', 'demo-plan-month'),
    mkSkip(2, 'BTCUSD', 'long', 'Missed entry', daysAgo(2), 63400, 62900, 2.6, 'ny', 'demo-plan-week'),
    mkSkip(3, 'BTCUSD', 'long', 'News event', daysAgo(0), 63800, 63200, 1.8, 'off', 'demo-plan-week'),
  )
  return trades
}

export const DEMO_TRADES: Trade[] = DEMO_MODE ? applyDemoPlanning(generateTrades(DEMO_ACCOUNTS)) : []

export function buildDemoDataset(): { accounts: Account[]; trades: Trade[] } {
  const accounts = buildDemoAccounts()
  return { accounts, trades: applyDemoPlanning(generateTrades(accounts)) }
}

/* ── Economic calendar (demo) ── a believable macro week anchored to "now":
   releases behind us carry actuals, the next high-impact one is a few hours
   ahead so the News hero has something to count down to. */
function econAt(dayOffset: number, hour: number, minute: number): number {
  const d = daysAgo(-dayOffset)
  /* Macro releases don't happen on weekends — roll future dates to Monday and
   * past ones back to Friday so the demo week always reads plausibly. */
  const dow = d.getDay()
  if (dow === 6) d.setDate(d.getDate() + (dayOffset > 0 ? 2 : -1))
  else if (dow === 0) d.setDate(d.getDate() + (dayOffset > 0 ? 1 : -2))
  d.setHours(hour, minute, 0, 0)
  return d.getTime()
}

export function buildDemoEconEvents(): EconEvent[] {
  const mk = (
    n: number,
    ts: number,
    currency: string,
    impact: EconEvent['impact'],
    title: string,
    forecast: string | null,
    previous: string | null,
    actual: string | null = null,
  ): EconEvent => ({ id: `demo-econ-${n}`, ts, title, currency, impact, forecast, previous, actual })

  const events: EconEvent[] = [
    mk(1, econAt(-2, 10, 0), 'EUR', 'medium', 'German Factory Orders m/m', '0.5%', '-0.2%', '1.2%'),
    mk(2, econAt(-2, 17, 30), 'USD', 'medium', 'Crude Oil Inventories', '-1.1M', '-3.7M', '-2.0M'),
    mk(3, econAt(-2, 23, 45), 'NZD', 'low', 'Visitor Arrivals m/m', null, '2.1%', '1.4%'),
    mk(4, econAt(-1, 9, 0), 'GBP', 'high', 'Claimant Count Change', '20.3K', '50.4K', '32.3K'),
    mk(5, econAt(-1, 12, 0), 'EUR', 'medium', 'ECB President Lagarde Speaks', null, null, null),
    mk(6, econAt(-1, 20, 0), 'USD', 'low', 'FOMC Member Waller Speaks', null, null, null),
    mk(7, econAt(0, 4, 30), 'AUD', 'high', 'Employment Change', '25.0K', '32.1K', '38.5K'),
    mk(8, econAt(0, 15, 30), 'USD', 'high', 'CPI m/m', '0.3%', '0.4%'),
    mk(9, econAt(0, 15, 30), 'USD', 'high', 'CPI y/y', '3.1%', '3.4%'),
    mk(10, econAt(0, 15, 30), 'USD', 'medium', 'Unemployment Claims', '236K', '229K'),
    mk(11, econAt(0, 17, 45), 'CAD', 'high', 'BOC Rate Statement', '4.50%', '4.75%'),
    mk(12, econAt(1, 12, 0), 'EUR', 'low', 'Industrial Production m/m', '0.2%', '-0.1%'),
    mk(13, econAt(1, 15, 30), 'USD', 'medium', 'PPI m/m', '0.1%', '-0.2%'),
    mk(14, econAt(1, 17, 0), 'USD', 'high', 'Prelim UoM Consumer Sentiment', '69.5', '68.2'),
    mk(15, econAt(2, 0, 0), 'CHF', 'holiday', 'Bank Holiday', null, null),
    mk(16, econAt(3, 5, 0), 'NZD', 'medium', 'Inflation Expectations q/q', null, '2.73%'),
    mk(17, econAt(3, 9, 0), 'GBP', 'high', 'CPI y/y', '2.0%', '2.0%'),
    mk(18, econAt(4, 15, 15), 'EUR', 'high', 'Main Refinancing Rate', '4.25%', '4.25%'),
    mk(19, econAt(4, 15, 30), 'USD', 'high', 'Retail Sales m/m', '0.4%', '0.1%'),
    mk(20, econAt(4, 16, 15), 'USD', 'medium', 'Industrial Production m/m', '0.3%', '0.9%'),
  ]
  return events.sort((a, b) => a.ts - b.ts)
}

export const DEMO_ECON_EVENTS: EconEvent[] = DEMO_MODE ? buildDemoEconEvents() : []

const BT_SET_DEFS = [
  { id: 'demo-bt-breakout', title: 'Asian breakout', accent: '#4DA3FF', desc: 'Asian session high/low breakout with momentum confirmation on the retest.' },
  { id: 'demo-bt-pullback', title: 'Trend pullback', accent: '#10B981', desc: 'Pullback to 50% fib + order block in a clean trend, LTF entry trigger.' },
] as const

const BT_SETUPS = ['Breakout retest', 'Failed break', 'Momentum', 'OB tap']

export function buildDemoBacktestSets(): BacktestSet[] {
  const base = Date.UTC(2026, 4, 1)
  return BT_SET_DEFS.map((d, i) => ({
    id: d.id,
    title: d.title,
    description: d.desc,
    accent: d.accent,
    cover: null,
    capital: DEMO_CAPITAL,
    defaultRiskPct: 1,
    assets: ['EURUSD', 'XAUUSD', 'BTCUSDT'],
    timingFrom: '2026-04-01',
    timingTo: '2026-05-31',
    order: i,
    createdAt: base + i * 86_400_000,
  }))
}

export function buildDemoBacktestTrades(): BacktestTrade[] {
  const rng = mulberry32(424242)
  const symbols = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'EURUSD', 'XAUUSD']
  const out: BacktestTrade[] = []
  let created = Date.UTC(2026, 4, 2)
  for (const set of BT_SET_DEFS) {
    const n = 16 + Math.floor(rng() * 6)
    for (let i = 0; i < n; i++) {
      created += (1 + Math.floor(rng() * 3)) * 3_600_000
      const roll = rng()
      const result: TradeResult = roll < 0.54 ? 'win' : roll < 0.9 ? 'lose' : 'be'
      const rr = result === 'win' ? Number((1 + rng() * 2.6).toFixed(2)) : result === 'lose' ? 1 : 0
      const symbol = symbols[Math.floor(rng() * symbols.length)]
      const side = rng() > 0.5 ? 'long' : 'short'
      const shotCount = rng() < 0.5 ? (rng() < 0.5 ? 3 : 2) : 0
      const screenshots: TradeScreenshot[] = Array.from({ length: shotCount }, (_, k) =>
        mockShot(i * 17 + k + 1, symbol, k + 1, side === 'long', SHOT_CAPTIONS[k % SHOT_CAPTIONS.length]),
      )
      out.push({
        id: `${set.id}-t${i}`,
        createdAt: created,
        setId: set.id,
        date: dateKey(new Date(created)),
        symbol,
        side,
        status: 'closed',
        accountId: null,
        entry: null,
        exit: null,
        stop: null,
        takeProfit: null,
        size: null,
        rr,
        riskPct: 1,
        result,
        session: null,
        entryTime: null,
        exitTime: null,
        htfPoi: null,
        ltfEntry: null,
        screenshots,
        psych: null,
        notes: '',
        setup: BT_SETUPS[Math.floor(rng() * BT_SETUPS.length)],
        tags: [],
      })
    }
  }
  return out
}

export const DEMO_BACKTEST_SETS: BacktestSet[] = DEMO_MODE ? buildDemoBacktestSets() : []
export const DEMO_BACKTEST_TRADES: BacktestTrade[] = DEMO_MODE ? buildDemoBacktestTrades() : []

// ── System (knowledge base) demo cards — populate /app/system so the landing
// toolkit shot shows a real, filled section instead of the empty state. ──
export function buildDemoSystemCards(): SystemCard[] {
  const defs: { title: string; accent: string; content: string }[] = [
    {
      title: 'Risk Management',
      accent: '#4DA3FF',
      content:
        '<h2>Position sizing</h2><p>Fixed 1% of account equity per idea. Size is derived from stop distance, never from conviction.</p><h2>Daily &amp; weekly caps</h2><p>Stop trading after −3R on the day or −6R on the week. No revenge trades.</p><h2>Correlation</h2><p>Treat correlated pairs as one position — max one open risk unit per driver.</p>',
    },
    {
      title: 'Pairs & Instruments',
      accent: '#10B981',
      content:
        '<h2>Core watchlist</h2><p>EURUSD, GBPUSD, XAUUSD, US30, BTCUSD. Only instruments I have a documented edge on.</p><h2>Sessions</h2><p>London open and New York overlap. Skip thin Asian range unless a level is in play.</p>',
    },
    {
      title: 'Entry Rules',
      accent: '#E0A93D',
      content:
        '<h2>Checklist</h2><p>HTF bias aligned, liquidity swept, displacement + FVG on entry TF, risk ≤ 1%.</p><h2>Invalidation</h2><p>Structure close beyond the point of interest — out before the stop if the read is wrong.</p>',
    },
    {
      title: 'Model — QM Reversal',
      accent: '#E8836F',
      content:
        '<h2>Context</h2><p>Quasimodo at a HTF extreme after a liquidity grab. Left shoulder = origin of the move.</p><h2>Entry</h2><p>Retest of the neckline with an LTF shift. Target the opposing liquidity pool.</p>',
    },
    {
      title: 'Model — Trend Continuation',
      accent: '#A78BFA',
      content:
        '<h2>Context</h2><p>Established trend, pullback into discount/premium. Trade with the daily direction only.</p><h2>Trigger</h2><p>Break of the minor counter-trend structure, entry on the retrace.</p>',
    },
    {
      title: 'Common Mistakes',
      accent: '#5fb8d4',
      content:
        '<h2>Recurring leaks</h2><p>Early entries before confirmation. Moving the stop. Trading the news spike. Oversizing after a win streak.</p><h2>Fix</h2><p>One setup per plan, one risk unit, log every deviation in the review.</p>',
    },
    {
      title: 'Top-Down Analysis',
      accent: '#4DA3FF',
      content:
        '<h2>Routine</h2><p>Monthly → weekly → daily bias, mark HTF POIs, then drop to 1H/15m for the trigger.</p><h2>Cadence</h2><p>Sunday prep, daily 20-minute refresh before London.</p>',
    },
  ]
  return defs.map((d, i) => ({
    id: `demo-sys-${i}`,
    title: d.title,
    cover: null,
    coverPath: null,
    accent: d.accent,
    content: d.content,
    order: i,
    createdAt: daysAgo(40 - i * 3).getTime(),
  }))
}

export const DEMO_SYSTEM_CARDS: SystemCard[] = DEMO_MODE ? buildDemoSystemCards() : []
