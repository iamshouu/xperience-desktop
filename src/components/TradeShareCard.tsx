import { forwardRef, type CSSProperties } from 'react'
import { useT } from '../hooks/useT'
import { pnlFor } from '../hooks/useDashboardData'
import { formatMoney, type Currency } from '../lib/profile'
import { formatHold, realizedPct, type ComputedTrade } from '../lib/trades'
import {
  CARD_SIZES,
  DEFAULT_PNL_CARD_OPTIONS,
  PNL_CARD_REFERENCE,
  type PnlCardOptions,
  type ShareOrientation,
} from './tradeShareCardConfig'

const FONT = "'Geist', system-ui, -apple-system, 'Segoe UI', sans-serif"
const CARD_BACKGROUND = '#161616'

interface ShareUser {
  name: string
  handle?: string
}

interface Props {
  trade: ComputedTrade
  capital: number
  currency: Currency
  orientation?: ShareOrientation
  user?: ShareUser
  options?: PnlCardOptions
}

function formatSharePrice(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '-'
  const abs = Math.abs(value)
  const maximumFractionDigits = abs >= 1_000 ? 2 : abs >= 1 ? 5 : 8
  return value.toLocaleString('en-US', { maximumFractionDigits })
}

function formatSignedMoney(value: number | null, currency: Currency): string {
  if (value == null || !Number.isFinite(value)) return '-'
  const sign = value > 0 ? '+' : value < 0 ? '-' : ''
  return `${sign}${formatMoney(Math.abs(value), currency)}`
}

function formatSignedPercent(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return '-'
  const sign = value > 0 ? '+' : value < 0 ? '-' : ''
  return `${sign}${Math.abs(value).toFixed(2)}%`
}

function formatTradeDate(date: string, time?: string | null): string {
  const cleanDate = date.trim().replaceAll('-', '.')
  return time?.trim() ? `${cleanDate} · ${time.trim()}` : cleanDate
}

function maskStyle(x: number, y: number, width: number, height: number): CSSProperties {
  return { position: 'absolute', left: x, top: y, width, height, background: CARD_BACKGROUND, zIndex: 1, pointerEvents: 'none' }
}

function textStyle(x: number, y: number, extra: CSSProperties = {}): CSSProperties {
  return { position: 'absolute', left: x, top: y, zIndex: 2, fontFamily: FONT, ...extra }
}

function Mask({ x, y, width, height }: { x: number; y: number; width: number; height: number }) {
  return <div aria-hidden="true" style={maskStyle(x, y, width, height)} />
}

function DynamicMetric({
  visible,
  labelBox,
  valueBox,
  value,
}: {
  visible: boolean
  labelBox: { x: number; y: number; width: number; height: number }
  valueBox: { x: number; y: number; width: number; height: number }
  value: string
}) {
  const box = visible ? valueBox : labelBox
  return (
    <>
      <Mask {...box} />
      {visible && (
        <div
          style={textStyle(valueBox.x, valueBox.y, {
            width: valueBox.width,
            height: valueBox.height,
            display: 'flex',
            alignItems: 'center',
            overflow: 'hidden',
            color: '#fff',
            fontSize: 46,
            lineHeight: 1,
            fontWeight: 500,
            letterSpacing: '-0.045em',
            whiteSpace: 'nowrap',
            textOverflow: 'ellipsis',
          })}
        >
          {value}
        </div>
      )}
    </>
  )
}

const TradeShareCard = forwardRef<HTMLDivElement, Props>(function TradeShareCard(
  { trade, capital, currency, orientation = 'vertical', user, options = DEFAULT_PNL_CARD_OPTIONS },
  ref,
) {
  const { t } = useT()
  const { w, h } = CARD_SIZES[orientation]
  const isClosed = trade.status === 'closed'
  const isWin = trade.effectiveResult === 'win'
  const isLoss = trade.effectiveResult === 'lose'
  const hasKnownResult = isWin || isLoss || trade.effectiveResult === 'be'
  const accent = isLoss ? '#f0525d' : isWin ? '#00b928' : '#b8b8b8'

  const pnl = isClosed && hasKnownResult ? pnlFor(trade, capital) : null
  const storedPercent = isClosed && hasKnownResult ? realizedPct(trade) : null
  const percent = storedPercent ?? (pnl != null && capital > 0 ? (pnl / capital) * 100 : null)
  const sideLabel = trade.side === 'long' ? t('tshare.long') : t('tshare.short')
  const direction = trade.side === 'long' ? '↗' : '↘'
  const statusLabel = !isClosed
    ? t('tshare.openPos')
    : isWin
      ? t('tshare.win')
      : isLoss
        ? t('tshare.loss')
        : t('tshare.breakEven')
  const hold = trade.holdMs != null && trade.holdMs > 0
    ? formatHold(trade.holdMs, { d: t('td.dur.d'), h: t('td.dur.h'), m: t('td.dur.m') }) ?? '-'
    : '-'
  const displayName = (user?.name ?? '').trim() || 'Trader'
  const handle = user?.handle?.trim()?.replace(/^@+/, '')
  const nickname = handle ? `@${handle}` : displayName
  const openDate = formatTradeDate(trade.date, trade.entryTime)
  const closeDate = isClosed ? formatTradeDate(trade.exitDate ?? trade.date, trade.exitTime) : t('tshare.openPos')

  const entryLabel = { x: 42, y: 690, width: 250, height: 150 }
  const lastLabel = { x: 332, y: 690, width: 270, height: 150 }
  const volumeLabel = { x: 650, y: 690, width: 235, height: 150 }
  const openDateLabel = { x: 42, y: 860, width: 250, height: 150 }
  const closeDateLabel = { x: 332, y: 860, width: 270, height: 150 }
  const holdLabel = { x: 650, y: 860, width: 235, height: 150 }
  const valueBox = (x: number, width: number) => ({ x, y: 775, width, height: 68 })
  const lowerValueBox = (x: number, width: number) => ({ x, y: 945, width, height: 68 })

  return (
    <div
      ref={ref}
      style={{ width: w, height: h, position: 'relative', overflow: 'hidden', background: CARD_BACKGROUND, isolation: 'isolate' }}
    >
      <img
        src={PNL_CARD_REFERENCE}
        alt=""
        crossOrigin="anonymous"
        draggable={false}
        style={{ position: 'absolute', inset: 0, width: w, height: h, display: 'block', zIndex: 0 }}
      />

      <Mask x={42} y={228} width={520} height={110} />
      <div style={textStyle(56, 234, { width: 500, color: '#fff', fontSize: 86, lineHeight: 1, fontWeight: 500, letterSpacing: '-0.075em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' })}>
        {trade.symbol.toUpperCase()}
      </div>

      <Mask x={42} y={345} width={440} height={80} />
      <div style={textStyle(54, 355, { display: 'flex', alignItems: 'center', gap: 18, color: accent, fontSize: 42, lineHeight: 1, fontWeight: 500, whiteSpace: 'nowrap' })}>
        <span style={{ fontSize: 55, lineHeight: 0.7 }}>{direction}</span>
        <span>{sideLabel}</span>
        <span style={{ color: '#b8b8b8', fontSize: 30 }}>{statusLabel}</span>
      </div>

      <Mask x={42} y={525} width={510} height={125} />
      <div style={textStyle(58, 532, { width: 520, color: '#fff', fontSize: Math.max(63, 89 - Math.max(0, formatSignedMoney(pnl, currency).length - 9) * 4), lineHeight: 1, fontWeight: 500, letterSpacing: '-0.065em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' })}>
        {formatSignedMoney(pnl, currency)}
      </div>

      <Mask x={475} y={538} width={360} height={78} />
      <div style={textStyle(478, 555, { width: 330, color: accent, fontSize: 48, lineHeight: 1, fontWeight: 500, letterSpacing: '-0.06em', whiteSpace: 'nowrap' })}>
        {formatSignedPercent(percent)}
      </div>

      <DynamicMetric visible={options.showEntryPrice} labelBox={entryLabel} valueBox={valueBox(55, 255)} value={formatSharePrice(trade.entry)} />
      <DynamicMetric visible={options.showLastPrice} labelBox={lastLabel} valueBox={valueBox(348, 255)} value={formatSharePrice(trade.exit)} />
      <DynamicMetric visible={options.showVolume} labelBox={volumeLabel} valueBox={valueBox(666, 220)} value={formatSharePrice(trade.size)} />
      <DynamicMetric visible={options.showDates} labelBox={openDateLabel} valueBox={lowerValueBox(55, 255)} value={openDate} />
      <DynamicMetric visible={options.showDates} labelBox={closeDateLabel} valueBox={lowerValueBox(348, 255)} value={closeDate} />
      <DynamicMetric visible={options.showHoldTime} labelBox={holdLabel} valueBox={lowerValueBox(666, 220)} value={hold} />

      {!options.showWatermark && <Mask x={0} y={1060} width={925} height={215} />}
      <Mask x={220} y={1270} width={500} height={100} />
      {options.showNickname && (
        <div style={textStyle(220, 1300, { width: 500, color: '#b8b8b8', textAlign: 'center', fontSize: 48, lineHeight: 1, fontWeight: 500, letterSpacing: '-0.04em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' })}>
          {nickname}
        </div>
      )}
    </div>
  )
})

export default TradeShareCard
