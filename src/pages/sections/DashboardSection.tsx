import { isReadonlyDemo } from '../../lib/demoSession'
import { lazy, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import {
  closestCorners,
  defaultDropAnimationSideEffects,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MeasuringStrategy,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
  type DropAnimation,
} from '@dnd-kit/core'
import {
  arrayMove,
  verticalListSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable'
import { CSS as DndCSS } from '@dnd-kit/utilities'
import { Calendar, Check, ChevronLeft, ChevronRight, GripVertical, LayoutGrid, X } from 'lucide-react'
import AvgRRChart from '../../components/AvgRRChart'
import AccountBalanceChart from '../../components/AccountBalanceChart'
import BalanceCard from '../../components/BalanceCard'
import ResultCard from '../../components/ResultCard'
import ProfitFactorCard from '../../components/ProfitFactorCard'
import RiskDrawdownCard from '../../components/RiskDrawdownCard'
import StreaksCard from '../../components/StreaksCard'
import ExecutionCard from '../../components/ExecutionCard'
import RiskPerTradeChart from '../../components/RiskPerTradeChart'
import TradingCostChart from '../../components/TradingCostChart'
import SessionBreakdown from '../../components/SessionBreakdown'
import MaxDrawdownGauge from '../../components/MaxDrawdownGauge'
import WinRateDonut from '../../components/WinRateDonut'
import TradingHours, { type HourStat } from '../../components/TradingHours'
import TradingRadar from '../../components/TradingRadar'
import ProfileAvatar from '../../components/ProfileAvatar'
import { DragCloneContext } from '../../components/dragClone'
import HoldTimeCard, { type HoldSample } from '../../components/HoldTimeCard'
import WidgetEmpty from '../../components/WidgetEmpty'
import SectionHeader from '../../components/SectionHeader'
import { useT } from '../../hooks/useT'
import { localeOf } from '../../lib/i18n'
import { useFocusTrap } from '../../hooks/useFocusTrap'
import { useProfile } from '../../hooks/useProfile'
import { useAccountsQuery } from '../../hooks/useAccounts'
import { useActiveAccount } from '../../hooks/useActiveAccount'
import { useTrades, useTradesQuery } from '../../hooks/useTrades'
import { useAuth } from '../../hooks/useAuth'
import { DEMO_MODE } from '../../lib/demoData'
import { capitalValue, currentTradingCapital, isAccountOpenForTrading } from '../../lib/accounts'
import type { ComputedTrade } from '../../lib/trades'
import { useDashboardData, pnlFor, type DashboardData, type DateRange } from '../../hooks/useDashboardData'
import { announceDashboardCustomized, markFirstStepFlag } from '../../lib/firstSteps'
import './dashboardWidgets.css'

const SetupsBreakdown = lazy(() => import('../../components/SetupsBreakdown'))

export default function DashboardSection() {
  const { t } = useT()
  const { user } = useAuth()
  const [profile] = useProfile()
  const [searchParams, setSearchParams] = useSearchParams()
  const customizeFromFirstStep = !isReadonlyDemo() && searchParams.get('first-step') === 'customize'
  const [widgetMgrOpen, setWidgetMgrOpen] = useState(false)

  const [period, setPeriod] = useState<PeriodId>('all')
  const [customRange, setCustomRange] = useState<DateRange | null>(null)
  const range = useMemo(
    () => computeRange(period, customRange),
    [period, customRange],
  )
  const handlePeriodChange = (p: PeriodId, r?: DateRange | null) => {
    setPeriod(p)
    if (r !== undefined) setCustomRange(r)
  }

  const { accounts, loading: accountsLoading } = useAccountsQuery()
  const [activeAccountId] = useActiveAccount()
  const baseCapital = useMemo(() => {
    const active = activeAccountId ? accounts.find((account) => account.id === activeAccountId) : null
    if (active && isAccountOpenForTrading(active)) return capitalValue(active.capital)
    return currentTradingCapital(accounts, profile.capital)
  }, [accounts, activeAccountId, profile.capital])
  const data = useDashboardData(baseCapital, range)
  const { accuracy, setups, pairs, metrics, sessions } = data
  const { trades, loading: dataLoading } = useTradesQuery()

  const [view] = useState<DashView>('overview')

  const [editMode, setEditMode] = useState(false)

  useEffect(() => {
    if (user?.uid) markFirstStepFlag(user.uid, 'dashboardVisited')
  }, [user?.uid])

  useEffect(() => {
    if (!customizeFromFirstStep) return
    const frame = window.requestAnimationFrame(() => {
      setEditMode(false)
      setWidgetMgrOpen(true)
      const next = new URLSearchParams(searchParams)
      next.delete('first-step')
      setSearchParams(next, { replace: true })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [customizeFromFirstStep, searchParams, setSearchParams])

  useEffect(() => {
    if (!editMode) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setEditMode(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [editMode])

  const dailyRiskBudget = profile.riskBudget ?? 3.0


  return (
    <div className="-mx-4 sm:-mx-8 lg:-mx-12 2xl:-mx-16">
      <div className="mx-4 pt-14 sm:mx-8 lg:mx-12 2xl:mx-16">
        <SectionHeader title={t('dash.title')} />
      </div>
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
        className="overflow-hidden rounded-none"
      >
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="flex items-center gap-3 border-b border-[rgb(var(--overlay)/0.06)] px-5 py-2.5 lg:px-6"
        >
          <UserChip />
        </motion.div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-b border-[rgb(var(--overlay)/0.06)] px-3 py-2 lg:px-4">
          <button
            type="button"
            onClick={() => {
              setEditMode(false)
              setWidgetMgrOpen(true)
            }}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[rgb(var(--overlay)/0.1)] bg-[rgb(var(--overlay)/0.03)] px-3.5 text-[12.5px] text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.06)] hover:text-ink-50 lg:min-h-9" disabled={isReadonlyDemo()}
          >
            <LayoutGrid size={14} /> {t('dash.widgets.manage')}
          </button>
          <button
            type="button"
            aria-pressed={editMode}
            onClick={() => setEditMode((current) => !current)}
            className={[
              'hidden min-h-9 items-center gap-2 rounded-lg border px-3.5 text-[12.5px] font-medium transition-colors lg:inline-flex',
              editMode
                ? 'border-ink-50 bg-ink-50 text-ink-950 hover:bg-white'
                : 'border-[rgb(var(--overlay)/0.1)] bg-[rgb(var(--overlay)/0.03)] text-ink-100 hover:bg-[rgb(var(--overlay)/0.06)] hover:text-ink-50',
            ].join(' ')} disabled={isReadonlyDemo()}
          >
            {editMode ? <Check size={14} strokeWidth={2.2} /> : <GripVertical size={14} />}
            {editMode ? t('dash.widgets.finishEdit') : t('dash.widgets.edit')}
          </button>
          <PeriodControl
            period={period}
            customRange={customRange}
            onPick={handlePeriodChange}
          />
        </div>

        <div className="min-w-0 p-4 lg:p-6">

          {view === 'overview' && (
            <OverviewView
              capital={baseCapital}
              currency={profile.currency}
              today={data.today}
              metrics={metrics}
              dailyRiskBudget={dailyRiskBudget}
              setups={setups}
              pairs={pairs}
              accuracy={accuracy}
              sessions={sessions}
              accounts={accounts}
              trades={trades}
              closedTrades={data.closedTrades}
              period={period}
              customRange={customRange}
              onPeriodChange={(p, r) => {
                setPeriod(p)
                if (r !== undefined) setCustomRange(r)
              }}
              editMode={editMode}
              loading={dataLoading || accountsLoading}
            />
          )}

        </div>
      </motion.div>
      <WidgetManagerModal open={widgetMgrOpen} onClose={() => setWidgetMgrOpen(false)} />
    </div>
  )
}

function buildTradingHours(
  closedTrades: ComputedTrade[],
  capFor: (t: ComputedTrade) => number,
): HourStat[] {
  const byHour = new Map<number, { pnl: number; count: number }>()
  for (const t of closedTrades) {
    if (!t.entryTime || !/^\d{1,2}:\d{2}$/.test(t.entryTime)) continue
    const hour = parseInt(t.entryTime.split(':')[0], 10)
    if (Number.isNaN(hour) || hour < 0 || hour > 23) continue
    const b = byHour.get(hour) ?? { pnl: 0, count: 0 }
    b.pnl += pnlFor(t, capFor(t)) ?? 0
    b.count += 1
    byHour.set(hour, b)
  }
  return [...byHour.entries()]
    .map(([hour, b]) => ({ hour, pnl: b.pnl, count: b.count }))
    .sort((a, b) => a.hour - b.hour)
}

function buildHoldSamples(closedTrades: ComputedTrade[]): HoldSample[] {
  const out: HoldSample[] = []
  for (const t of closedTrades) {
    // holdMs accounts for multi-day positions (exitDate), not just same-day time.
    if (t.holdMs == null || t.holdMs <= 0) continue
    out.push({ minutes: t.holdMs / 60000, side: t.side })
  }
  return out
}



function OverviewView({
  capital,
  currency,
  today,
  metrics,
  accuracy,
  sessions,
  accounts,
  closedTrades,
  editMode,
  loading,
}: {
  capital: number
  currency: 'USD' | 'EUR' | 'RUB' | 'USDT'
  today: DashboardData['today']
  metrics: DashboardData['metrics']
  dailyRiskBudget: number
  setups: DashboardData['setups']
  pairs: DashboardData['pairs']
  accuracy: DashboardData['accuracy']
  sessions: DashboardData['sessions']
  accounts: ReturnType<typeof useAccountsQuery>['accounts']
  trades: ReturnType<typeof useTrades>
  closedTrades: ComputedTrade[]
  period: PeriodId
  customRange: DateRange | null
  onPeriodChange: (p: PeriodId, r?: DateRange | null) => void
  editMode: boolean
  loading: boolean
}) {
  const { t } = useT()
  const hasTradingAccount = accounts.length > 0


  const accountCapMap = new Map(accounts.map((a) => [a.id, a.capital]))
  const capForTrade = (t: ComputedTrade) =>
    (t.accountId ? accountCapMap.get(t.accountId) : null) ?? capital

  let totalWon = 0
  let totalLost = 0
  let netPnl = 0
  let winCount = 0
  let lossCount = 0
  let bestTrade = 0
  let worstTrade = 0
  for (const t of closedTrades) {
    const p = pnlFor(t, capForTrade(t)) ?? 0
    netPnl += p
    if (t.effectiveResult === 'win') {
      winCount += 1
      if (p > 0) totalWon += p
    } else if (t.effectiveResult === 'lose') {
      lossCount += 1
      if (p < 0) totalLost += Math.abs(p)
    }
    if (p > bestTrade) bestTrade = p
    if (p < worstTrade) worstTrade = p
  }
  const avgPnl = closedTrades.length > 0 ? netPnl / closedTrades.length : 0
  const netPnlPct = capital > 0 ? (netPnl / capital) * 100 : 0
  const decidedCount = winCount + lossCount
  const periodWinRate = decidedCount > 0 ? (winCount / decidedCount) * 100 : 0
  const avgWin = winCount > 0 ? totalWon / winCount : 0
  const avgLoss = lossCount > 0 ? totalLost / lossCount : 0

  const hasTrades = closedTrades.length > 0

  const balanceHistory = useMemo(() => {
    if (closedTrades.length === 0) return []
    // Order by trade DATE (not entry/createdAt) so the equity curve reads left→right
    // chronologically even when historical trades are logged out of order.
    const chrono = [...closedTrades].sort((a, b) => {
      const d = new Date(a.date).getTime() - new Date(b.date).getTime()
      return d !== 0 ? d : a.createdAt - b.createdAt
    })
    let running = capital
    const start = { day: 0, balance: capital, pct: 0, date: chrono[0]?.date ?? '' }
    const pts = [start]
    chrono.forEach((t, i) => {
      running += pnlFor(t, capForTrade(t)) ?? 0
      pts.push({
        day: i + 1,
        balance: running,
        pct: capital > 0 ? ((running - capital) / capital) * 100 : 0,
        date: t.date,
      })
    })
    return pts
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closedTrades, capital])
  const currentBalance = balanceHistory.length > 0 ? balanceHistory[balanceHistory.length - 1].balance : capital

  const {
    isVisible: savedWidgetVisible,
    order: widgetOrder,
    setOrder: setWidgetOrder,
  } = useDashboardWidgets()
  const isWidgetVisible = (id: DashboardWidgetId) => savedWidgetVisible(id)
  const [setupsExpanded, setSetupsExpanded] = useState(false)

  const renderWidgetContent = (id: DashboardWidgetId): React.ReactNode => {
    switch (id) {
      case 'balance':
        if (!hasTradingAccount) {
          return (
            <WidgetEmpty
              title={t('wbal.totalAccountBalance')}
              hint={t('trades.needAccount.title')}
            />
          )
        }
        return (
          <BalanceCard
            currentBalance={currentBalance}
            currency={currency}
            history={balanceHistory}
            monthPnl={hasTrades ? netPnl : null}
          />
        )

      case 'account-balance':
        if (!hasTradingAccount) {
          return <WidgetEmpty title={t('wacctbal.title')} hint={t('trades.needAccount.title')} />
        }
        return (
          <AccountBalanceChart
            currency={currency}
            currentBalance={currentBalance}
            data={hasTrades ? balanceHistory : []}
            summary={{
              winRate: periodWinRate,
              profitFactor: totalLost > 0 ? totalWon / totalLost : totalWon > 0 ? Infinity : null,
              tradeCount: closedTrades.length,
              averageTrade: avgPnl,
              pnl: netPnl,
            }}
          />
        )

      case 'result':
        return (
          <ResultCard
            currency={currency}
            netPnl={netPnl}
            netPnlPct={netPnlPct}
            avgPnl={avgPnl}
            todayPnl={today.pnl}
            totalWon={totalWon}
            totalLost={totalLost}
            tradeCount={closedTrades.length}
            winRate={periodWinRate}
            bestTrade={bestTrade}
            worstTrade={worstTrade}
            avgWin={avgWin}
            avgLoss={avgLoss}
          />
        )

      case 'won-lost':
        return (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="liquid-glass flex h-full flex-col overflow-hidden rounded-2xl p-5"
          >
            <WonLostCard
              wins={accuracy.wins}
              losses={accuracy.losses}
              be={accuracy.breakevens}
            />
          </motion.div>
        )

      case 'avg-rr':
        return (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="liquid-glass flex h-full min-h-0 flex-col overflow-hidden rounded-2xl p-5"
          >
            <AvgRRChart
              trades={closedTrades}
              avgPnl={avgPnl}
              winRate={accuracy.value}
              currency={currency}
            />
          </motion.div>
        )

      case 'avg-risk': {
        const riskData = closedTrades
          .filter((t) => t.riskPct != null)
          .slice(-12)
          .map((t) => ({ tradeId: t.id, risk: t.riskPct!, date: t.date }))
        return <RiskPerTradeChart data={riskData} maxRisk={2} />
      }

      case 'session':
        return <SessionBreakdown sessions={sessions} />

      case 'max-dd':
        return (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="h-full"
          >
            <MaxDrawdownGauge maxDD={metrics.maxDD} hasTrades={hasTrades} />
          </motion.div>
        )

      case 'trading-hours': {
        const hoursData = buildTradingHours(closedTrades, capForTrade)
        return <TradingHours data={hoursData} currency={currency} />
      }

      case 'radar':
        return <TradingRadar trades={closedTrades} />

      case 'trading-cost':
        return (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="h-full"
          >
            <TradingCostChart trades={closedTrades} currency={currency} capitalFor={capForTrade} />
          </motion.div>
        )

      case 'setups':
        return (
          <Suspense fallback={<WidgetLoading />}>
            <SetupsBreakdown
              trades={closedTrades}
              expanded={setupsExpanded}
              onToggleExpanded={() => setSetupsExpanded((current) => !current)}
            />
          </Suspense>
        )

      case 'hold-time':
        return <HoldTimeCard data={buildHoldSamples(closedTrades)} />

      case 'profit-factor':
        return <ProfitFactorCard grossWin={totalWon} grossLoss={totalLost} currency={currency} />

      case 'risk-dd':
        return <RiskDrawdownCard equity={balanceHistory.map((p) => p.balance)} netPnl={netPnl} currency={currency} />

      case 'streaks':
        return <StreaksCard trades={closedTrades} />

      case 'execution':
        return <ExecutionCard trades={closedTrades} />

      default:
        return null
    }
  }

  const renderWidget = (id: DashboardWidgetId): React.ReactNode => {
    return (
      <DeferredMount
        index={WIDGET_STAGGER_INDEX[id] ?? 0}
        render={() => renderWidgetContent(id)}
      />
    )
  }


  const sortableIds = widgetOrder.filter(
    (id) => id !== 'account-balance' && isWidgetVisible(id),
  )

  const [gridReady, setGridReady] = useState(false)
  useEffect(() => {
    const id = setTimeout(() => setGridReady(true), 32)
    return () => clearTimeout(id)
  }, [])

  const reorderSortable = (newSortableIds: DashboardWidgetId[]) => {
    setWidgetOrder((prev) => {
      const sortableSet = new Set(newSortableIds)
      let i = 0
      return prev.map((id) => (sortableSet.has(id) ? newSortableIds[i++] : id))
    })
  }

  return (
    <div className="py-2">
      {gridReady && !loading ? (
        <WidgetSortableGrid
          ids={sortableIds}
          renderWidget={renderWidget}
          onReorder={reorderSortable}
          setupsExpanded={setupsExpanded}
          editMode={editMode}
          moveLabel={t('dash.widgets.move')}
          pinned={
            isWidgetVisible('account-balance') ? (
              <div className="dashboard-widget h-[400px]">
                {renderWidget('account-balance')}
              </div>
            ) : null
          }
        />
      ) : (
        <DashboardSkeleton />
      )}
    </div>
  )
}

function SkeletonBox({ h }: { h: number }) {
  return (
    <div
      className="liquid-glass animate-pulse rounded-2xl"
      style={{ height: h, opacity: 0.5 }}
    />
  )
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
      <div className="flex flex-1 flex-col gap-3">
        <SkeletonBox h={300} />
        <SkeletonBox h={260} />
      </div>
      <div className="flex flex-[1.6] flex-col gap-3">
        <SkeletonBox h={400} />
        <div className="flex gap-3">
          <div className="flex-1"><SkeletonBox h={240} /></div>
          <div className="flex-1"><SkeletonBox h={240} /></div>
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-3">
        <SkeletonBox h={300} />
        <SkeletonBox h={260} />
      </div>
    </div>
  )
}

const SETUPS_LAYOUT_ID = 'dashboard-setups-widget'
const WIDGET_LAYOUT_TRANSITION = {
  type: 'spring',
  stiffness: 250,
  damping: 30,
  mass: 0.82,
} as const

function SortableWidget({
  id,
  className,
  layoutId,
  editMode,
  moveLabel,
  children,
}: {
  id: DashboardWidgetId
  className?: string
  layoutId?: string
  editMode: boolean
  moveLabel: string
  children: React.ReactNode
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled: !editMode })
  return (
    <motion.div
      layout={layoutId ? true : 'position'}
      layoutId={layoutId}
      transition={WIDGET_LAYOUT_TRANSITION}
      className={className}
      style={{ willChange: 'transform' }}
    >
      <div
        ref={setNodeRef}
        style={{
          transform: DndCSS.Transform.toString(transform),
          transition,
          opacity: isDragging ? 0.25 : 1,
        }}
        className="dashboard-widget group/widget relative h-full rounded-2xl [touch-action:pan-y]"
      >
        {editMode && (
          <button
            type="button"
            {...attributes}
            {...listeners}
            aria-label={moveLabel}
            className="absolute -left-3 -top-3 z-30 hidden h-8 w-8 touch-none cursor-grab items-center justify-center rounded-lg border border-[rgb(var(--overlay)/0.16)] bg-ink-900/95 text-ink-50 shadow-md backdrop-blur-md transition hover:border-[rgb(var(--overlay)/0.28)] hover:bg-ink-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70 active:cursor-grabbing lg:flex"
          >
            <GripVertical size={17} strokeWidth={1.8} aria-hidden="true" />
          </button>
        )}
        <div className="h-full">{children}</div>
      </div>
    </motion.div>
  )
}

function WidgetSortableGrid({
  ids,
  renderWidget,
  onReorder,
  setupsExpanded,
  editMode,
  moveLabel,
  pinned,
}: {
  ids: DashboardWidgetId[]
  renderWidget: (id: DashboardWidgetId) => React.ReactNode
  onReorder: (newIds: DashboardWidgetId[]) => void
  setupsExpanded: boolean
  editMode: boolean
  moveLabel: string
  pinned?: React.ReactNode
}) {
  const sensors = useSensors(
    // Mouse drags after a tiny move; touch needs a short press-and-hold so a
    // normal finger swipe scrolls the page instead of grabbing a widget.
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const cellClass = (id: DashboardWidgetId): string => {
    if (id === 'balance') return 'h-[400px]'
    if (id === 'avg-rr') return 'h-[280px]'
    return ''
  }

  const [cols, setCols] = useState<DashboardWidgetId[][]>(() =>
    distributeColumns(ids, readWidgetColumns()),
  )

  // Visibility changes do not need to synchronously write a second state
  // snapshot. Deriving the active layout avoids an extra render of every
  // dashboard widget while keeping the saved layout as the source of truth.
  const layoutCols = useMemo(() => distributeColumns(ids, cols), [cols, ids])

  const visibleCols = setupsExpanded
    ? layoutCols.map((col) => col.filter((id) => id !== 'setups'))
    : layoutCols
  const [activeId, setActiveId] = useState<DashboardWidgetId | null>(null)

  const findCol = (id: DashboardWidgetId): number =>
    layoutCols.findIndex((col) => col.includes(id))

  const handleDragStart = (e: DragStartEvent) => {
    setActiveId(e.active.id as DashboardWidgetId)
  }

  const handleDragEnd = (e: DragEndEvent) => {
    setActiveId(null)
    const { active, over } = e
    if (!over) {
      onReorder(layoutCols.flat())
      return
    }
    const activeIdLocal = active.id as DashboardWidgetId
    const overIdLocal = over.id as DashboardWidgetId
    const fromCol = findCol(activeIdLocal)
    const toCol = findCol(overIdLocal)
    if (fromCol === -1 || toCol === -1) {
      onReorder(layoutCols.flat())
      return
    }

    let nextCols = layoutCols
    if (fromCol === toCol) {
      if (activeIdLocal !== overIdLocal) {
        const col = layoutCols[fromCol]
        const oldIdx = col.indexOf(activeIdLocal)
        const newIdx = col.indexOf(overIdLocal)
        nextCols = layoutCols.map((c, index) =>
          index === fromCol ? arrayMove(c, oldIdx, newIdx) : c,
        )
      }
    } else {
      nextCols = layoutCols.map((col) => [...col])
      const fromIdx = nextCols[fromCol].indexOf(activeIdLocal)
      if (fromIdx !== -1) nextCols[fromCol].splice(fromIdx, 1)
      const overIdx = nextCols[toCol].indexOf(overIdLocal)
      const insertAt = overIdx >= 0 ? overIdx : nextCols[toCol].length
      nextCols[toCol].splice(insertAt, 0, activeIdLocal)
    }
    setCols(nextCols)
    writeWidgetColumns(nextCols)
    onReorder(nextCols.flat())
  }
  const handleDragCancel = () => setActiveId(null)

  const dropAnimation: DropAnimation = {
    duration: 220,
    easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
    sideEffects: defaultDropAnimationSideEffects({
      styles: { active: { opacity: '0.25' } },
    }),
  }

  return (
    <LayoutGroup id="dashboard-widget-layout">
      <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
        <div className="flex min-w-0 flex-col gap-3 lg:flex-1">
          <SortableContext items={visibleCols[0]} strategy={verticalListSortingStrategy}>
            {visibleCols[0].map((id) => (
              <SortableWidget
                  key={id}
                  id={id}
                  className={cellClass(id)}
                  layoutId={id === 'setups' ? SETUPS_LAYOUT_ID : undefined}
                  editMode={editMode}
                  moveLabel={moveLabel}
                >
                {renderWidget(id)}
              </SortableWidget>
            ))}
          </SortableContext>
        </div>

        <div className="flex min-w-0 flex-col gap-3 lg:flex-[2]">
          {pinned}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
            <div className="flex min-w-0 flex-col gap-3 sm:flex-1">
              <SortableContext items={visibleCols[1]} strategy={verticalListSortingStrategy}>
                {visibleCols[1].map((id) => (
                  <SortableWidget
                  key={id}
                  id={id}
                  className={cellClass(id)}
                  layoutId={id === 'setups' ? SETUPS_LAYOUT_ID : undefined}
                  editMode={editMode}
                  moveLabel={moveLabel}
                >
                    {renderWidget(id)}
                  </SortableWidget>
                ))}
              </SortableContext>
            </div>
            <div className="flex min-w-0 flex-col gap-3 sm:flex-1">
              <SortableContext items={visibleCols[2]} strategy={verticalListSortingStrategy}>
                {visibleCols[2].map((id) => (
                  <SortableWidget
                  key={id}
                  id={id}
                  className={cellClass(id)}
                  layoutId={id === 'setups' ? SETUPS_LAYOUT_ID : undefined}
                  editMode={editMode}
                  moveLabel={moveLabel}
                >
                    {renderWidget(id)}
                  </SortableWidget>
                ))}
              </SortableContext>
            </div>
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-3 lg:flex-1">
          <SortableContext items={visibleCols[3]} strategy={verticalListSortingStrategy}>
            {visibleCols[3].map((id) => (
              <SortableWidget
                  key={id}
                  id={id}
                  className={cellClass(id)}
                  layoutId={id === 'setups' ? SETUPS_LAYOUT_ID : undefined}
                  editMode={editMode}
                  moveLabel={moveLabel}
                >
                {renderWidget(id)}
              </SortableWidget>
            ))}
          </SortableContext>
        </div>
      </div>

      {setupsExpanded && ids.includes('setups') ? (
        <motion.div
          layout
          layoutId={SETUPS_LAYOUT_ID}
          transition={WIDGET_LAYOUT_TRANSITION}
          className="dashboard-widget mt-3 min-w-0"
          style={{ willChange: 'transform, width, height' }}
        >
          {renderWidget('setups')}
        </motion.div>
      ) : null}

      <DragOverlay dropAnimation={dropAnimation}>
        {activeId ? (
          <DragCloneContext.Provider value={true}>
            <div
              className={[
                'dashboard-widget rounded-2xl ring-2 ring-accent/60 shadow-[0_28px_72px_-20px_rgba(0,0,0,0.85)]',
                cellClass(activeId),
              ].join(' ')}
              style={{
                cursor: 'grabbing',
                transform: 'scale(1.03)',
                transformOrigin: 'center',
              }}
            >
              <div className="h-full">{renderWidget(activeId)}</div>
            </div>
          </DragCloneContext.Provider>
        ) : null}
      </DragOverlay>
      </DndContext>
    </LayoutGroup>
  )
}




const WL_WIN = 'var(--color-up)'
const WL_LOSS = 'var(--color-down)'
const WL_BE = 'var(--color-ink-300)'

function WonLostCard({
  wins,
  losses,
  be,
}: {
  wins: number
  losses: number
  be: number
}) {
  const { t } = useT()
  const total = wins + losses + be
  const decided = wins + losses
  const winRate = decided > 0 ? (wins / decided) * 100 : 0
  const segments = [
    { id: 'w', value: wins,   color: WL_WIN },
    { id: 'b', value: be,     color: WL_BE },
    { id: 'l', value: losses, color: WL_LOSS },
  ]

  if (total === 0) {
    return <WidgetEmpty title={t('dash.winRateTitle')} hint={t('dash.wonLostEmpty')} framed={false} />
  }

  return (
    <div className="flex h-full flex-col min-h-0">
      <div className="flex items-baseline justify-between gap-3">
        <div className="flex items-baseline gap-2.5">
          <span className="text-[13px] font-semibold tracking-[-0.01em] text-ink-50">
            {t('dash.winRateTitle')}
          </span>
        </div>
        <span className="font-mono text-[10.5px] tabular-nums text-ink-100">
          {t('dash.closedCount', { n: total })}
        </span>
      </div>

      <div className="flex-1 mt-3 flex flex-col items-center justify-center gap-5 min-h-0">
        <div className="relative shrink-0">
          <WinRateDonut segments={segments} size={180} strokeWidth={18} />
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center leading-none">
            <span
              className="font-mono text-[40px] leading-none tracking-[-0.02em]"
              style={{
                fontWeight: 500,
                color: winRate >= 50 ? WL_WIN : winRate > 0 ? WL_LOSS : 'var(--color-ink-200)',
              }}
            >
              {Math.round(winRate)}<span className="text-[22px] text-ink-100 ml-0.5">%</span>
            </span>
            <span className="mt-2 text-[10px] uppercase tracking-[0.18em] text-ink-100">
              {t('dash.winRateLower')}
            </span>
          </div>
        </div>

        <div className="w-full grid grid-cols-3 gap-2">
          <MetricLeg color={WL_WIN} label={t('dash.wins')} count={wins} pct={(wins / total) * 100} />
          <MetricLeg color={WL_BE} label={t('dash.breakEven')} count={be} pct={(be / total) * 100} />
          <MetricLeg color={WL_LOSS} label={t('dash.losses')} count={losses} pct={(losses / total) * 100} />
        </div>
      </div>
    </div>
  )
}

function MetricLeg({
  color,
  label,
  count,
  pct,
}: {
  color: string
  label: string
  count: number
  pct: number
}) {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="flex items-center gap-1">
        <span
          className="inline-block h-1.5 w-1.5 rounded-full"
          style={{ background: color }}
        />
        <span className="text-[9.5px] uppercase tracking-[0.12em] text-ink-100 truncate">
          {label}
        </span>
      </div>
      <span
        className="font-mono text-[20px] leading-none tracking-[-0.01em]"
        style={{ color, fontWeight: 600 }}
      >
        {count}
      </span>
      <span className="font-mono text-[11px] text-ink-100" style={{ fontWeight: 500 }}>
        {Math.round(pct)}%
      </span>
    </div>
  )
}




type DashView = 'overview'

export const PERIOD_SEGMENTS: { id: Exclude<PeriodId, 'custom'>; label: string }[] = [
  { id: 'today',   label: 'D'   },
  { id: 'week',    label: 'W'   },
  { id: 'month',   label: 'M'   },
  { id: 'quarter', label: 'Q'   },
  { id: 'year',    label: 'Y'   },
  { id: 'all',     label: 'ALL' },
]

export function PeriodControl({
  period,
  customRange,
  onPick,
  popoverAlign = 'right',
}: {
  period: PeriodId
  customRange: DateRange | null
  onPick: (p: PeriodId, r?: DateRange | null) => void
  popoverAlign?: 'left' | 'right'
}) {
  const { t } = useT()
  const [calOpen, setCalOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!calOpen) return
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setCalOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCalOpen(false)
    }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [calOpen])

  const customActive = period === 'custom'

  return (
    <div ref={ref} className="relative flex max-w-full items-center gap-1.5">
      <div className="xp-segmented flex items-center rounded-full border border-control-border bg-[rgb(var(--overlay)/0.02)] p-1">
        {PERIOD_SEGMENTS.map((seg) => {
          const active = period === seg.id
          return (
            <button
              key={seg.id}
              type="button"
              onClick={() => onPick(seg.id, null)}
              aria-pressed={active}
              className={[
                'relative min-h-11 rounded-lg px-2 py-1.5 text-[12.5px] font-semibold tracking-[0.02em] transition-colors sm:min-h-10 sm:px-3',
                active ? 'text-secondary-foreground' : 'text-ink-100 hover:text-accent',
              ].join(' ')}
            >
              {active && (
                <motion.span
                  layoutId="period-seg-pill" data-segment-indicator
                  transition={{ type: 'spring', stiffness: 420, damping: 34, mass: 0.6 }}
                  aria-hidden
                  className="absolute inset-0 rounded-full bg-secondary"
                />
              )}
              <span className="relative z-[1]">{seg.label}</span>
            </button>
          )
        })}
      </div>

      <button
        type="button"
        onClick={() => setCalOpen((v) => !v)}
        aria-label={t('dash.pickExactDates')}
        className={[
          'xp-control flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition-colors sm:h-10 sm:w-10',
          customActive || calOpen
            ? 'border-[rgb(var(--overlay)/0.2)] bg-[rgb(var(--overlay)/0.06)] text-ink-50'
            : 'border-[rgb(var(--overlay)/0.06)] bg-[rgb(var(--overlay)/0.02)] text-ink-100 hover:text-ink-50',
        ].join(' ')}
      >
        <Calendar size={17} strokeWidth={1.75} />
      </button>

      <AnimatePresence>
        {calOpen && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className={[
              'glass absolute top-full z-50 mt-2 w-[300px] max-w-[calc(100vw-2rem)] rounded-xl p-4 shadow-[0_20px_60px_-20px_rgba(0,0,0,0.7)]',
              popoverAlign === 'left' ? 'left-0' : 'right-0',
            ].join(' ')}
          >
            <DashboardCalendar
              period={period}
              customRange={customRange}
              onPick={onPick}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function UserChip() {
  const { user } = useAuth()
  const [profile] = useProfile()
  const name = user?.displayName ?? user?.email?.split('@')[0] ?? (isReadonlyDemo() || DEMO_MODE ? 'Demo Trader' : null)
  if (!name) return null
  return (
    <div className="flex items-center gap-2.5">
      <ProfileAvatar
        photo={profile.avatarPhoto}
        name={name}
        className="h-8 w-8 rounded-full border border-[rgb(var(--overlay)/0.1)] bg-[rgb(var(--overlay)/0.055)]"
        markClassName="h-[58%] w-[58%]"
      />
      <span
        className="max-w-[200px] truncate text-[13px] font-medium leading-none text-ink-100"
        title={name}
      >
        {name}
      </span>
    </div>
  )
}














export type DashboardWidgetId =
  | 'balance' | 'account-balance' | 'result' | 'won-lost'
  | 'avg-rr' | 'avg-risk' | 'session' | 'max-dd' | 'trading-hours' | 'radar'
  | 'setups'
  | 'trading-cost'
  | 'hold-time'
  | 'profit-factor'
  | 'risk-dd'
  | 'streaks'
  | 'execution'

const DASHBOARD_WIDGETS_META: {
  id: DashboardWidgetId
  label: string
  hint: string
  gridClass: string
  colSpan: 1 | 2
  toggleable: boolean
}[] = [
  { id: 'balance',         label: 'dwm.balance.l',          hint: 'dwm.balance.h',          gridClass: 'lg:col-start-1 lg:row-start-1 lg:aspect-square',                 colSpan: 1, toggleable: true  },
  { id: 'account-balance', label: 'dwm.acctBal.l', hint: 'dwm.acctBal.h',                  gridClass: 'lg:col-start-2 lg:col-span-2 lg:row-start-1 lg:aspect-[2/1]',     colSpan: 2, toggleable: true  },
  { id: 'result',          label: 'dwm.result.l',          hint: 'dwm.result.h',                   gridClass: 'lg:col-start-4 lg:row-start-1',                                  colSpan: 1, toggleable: true  },
  { id: 'won-lost',        label: 'dwm.winrate.l',         hint: 'dwm.winrate.h',         gridClass: 'lg:col-start-4 lg:row-start-2',                                  colSpan: 1, toggleable: true  },
  { id: 'avg-rr',          label: 'dwm.avgrr.l',     hint: 'dwm.avgrr.h',              gridClass: 'lg:col-start-1 lg:row-start-2 lg:self-start lg:aspect-[4/3]', colSpan: 1, toggleable: true  },
  { id: 'avg-risk',        label: 'dwm.avgrisk.l',  hint: 'dwm.avgrisk.h',          gridClass: 'lg:col-start-2 lg:col-span-1 lg:row-start-2 lg:self-start',       colSpan: 1, toggleable: true  },
  { id: 'session',         label: 'dwm.session.l',          hint: 'dwm.session.h',          gridClass: 'lg:col-start-3 lg:col-span-1 lg:row-start-2 lg:self-start',       colSpan: 1, toggleable: true  },
  { id: 'max-dd',          label: 'dwm.maxdd.l',    hint: 'dwm.maxdd.h',           gridClass: 'lg:col-start-1 lg:col-span-1 lg:row-start-3 lg:self-start',       colSpan: 1, toggleable: true  },
  { id: 'trading-hours',   label: 'dwm.hours.l',   hint: 'dwm.hours.h', gridClass: 'lg:col-start-2 lg:row-start-3 lg:self-start',              colSpan: 1, toggleable: true  },
  { id: 'radar',           label: 'dwm.radar.l', hint: 'dwm.radar.h', gridClass: 'lg:col-start-3 lg:row-start-3 lg:self-start',            colSpan: 1, toggleable: true  },
  { id: 'trading-cost',    label: 'dwm.pairs.l',           hint: 'dwm.pairs.h',                gridClass: 'lg:col-start-4 lg:row-start-3 lg:self-start',            colSpan: 1, toggleable: true  },
  { id: 'setups',          label: 'dwm.setups.l',          hint: 'dwm.setups.h', gridClass: 'lg:col-start-1 lg:col-span-2 lg:row-start-4 lg:self-start', colSpan: 2, toggleable: true  },
  { id: 'hold-time',       label: 'dwm.hold.l',       hint: 'dwm.hold.h',        gridClass: 'lg:col-start-3 lg:row-start-4 lg:self-start',                colSpan: 1, toggleable: true  },
  { id: 'profit-factor',   label: 'dwm.pf.l',         hint: 'dwm.pf.h',          gridClass: 'lg:col-start-4 lg:row-start-4 lg:self-start',                colSpan: 1, toggleable: true  },
  { id: 'risk-dd',         label: 'dwm.rdd.l',        hint: 'dwm.rdd.h',         gridClass: 'lg:col-start-1 lg:row-start-5 lg:self-start',                colSpan: 1, toggleable: true  },
  { id: 'streaks',         label: 'dwm.streaks.l',    hint: 'dwm.streaks.h',     gridClass: 'lg:col-start-2 lg:row-start-5 lg:self-start',                colSpan: 1, toggleable: true  },
  { id: 'execution',       label: 'dwm.exec.l',       hint: 'dwm.exec.h',        gridClass: 'lg:col-start-3 lg:row-start-5 lg:self-start',                colSpan: 1, toggleable: true  },
]

const DEFAULT_WIDGET_ORDER: DashboardWidgetId[] = DASHBOARD_WIDGETS_META.map((w) => w.id)

const STAGGER_ORDER: DashboardWidgetId[] = [
  'balance', 'account-balance', 'result',
  'avg-rr', 'avg-risk',
  'radar',
  'max-dd', 'session', 'trading-hours',
  'trading-cost', 'setups',
  'won-lost', 'profit-factor', 'risk-dd', 'streaks', 'execution', 'hold-time',
]
const WIDGET_STAGGER_INDEX: Record<string, number> = Object.fromEntries(
  STAGGER_ORDER.map((id, i) => [id, i]),
)

const EAGER_WIDGETS = 3
const STAGGER_STEP_MS = 50
const WIDGET_OBSERVER_MARGIN = '320px 0px'

function WidgetLoading() {
  return <div className="liquid-glass h-full min-h-[240px] animate-pulse rounded-2xl" style={{ opacity: 0.45 }} />
}

function DeferredMount({ index, render }: { index: number; render: () => React.ReactNode }) {
  const isClone = useContext(DragCloneContext)
  const [show, setShow] = useState(isClone || index < EAGER_WIDGETS)
  const placeholderRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (show) return

    const placeholder = placeholderRef.current
    if (!placeholder || typeof IntersectionObserver === 'undefined') {
      const target = (index - EAGER_WIDGETS + 1) * STAGGER_STEP_MS
      const id = window.setTimeout(() => setShow(true), Math.max(0, target))
      return () => clearTimeout(id)
    }

    // Chart widgets do not need to allocate SVG/canvas work until they are close
    // to the viewport. The small margin keeps scrolling smooth without eagerly
    // mounting the entire dashboard.
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        observer.disconnect()
        setShow(true)
      },
      { rootMargin: WIDGET_OBSERVER_MARGIN },
    )
    observer.observe(placeholder)
    return () => {
      observer.disconnect()
    }
  }, [index, show])

  if (show) return <>{render()}</>
  return <div ref={placeholderRef} className="h-full min-h-[240px]" aria-busy="true"><WidgetLoading /></div>
}
const WIDGET_VISIBILITY_KEY = 'x-perience.dashboard-widgets'
const WIDGET_ORDER_KEY = 'x-perience.dashboard-widget-order'
const WIDGET_COLUMNS_KEY = 'x-perience.dashboard-widget-columns'
const WIDGET_SYNC_EVENT = 'x-perience:dashboard-widgets-change'

function isValidWidgetId(x: unknown): x is DashboardWidgetId {
  return typeof x === 'string' && DASHBOARD_WIDGETS_META.some((w) => w.id === x)
}

function readWidgetVisibility(): Record<string, boolean> {
  if (isReadonlyDemo()) return {}
  try {
    const raw = localStorage.getItem(WIDGET_VISIBILITY_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function writeWidgetVisibility(state: Record<string, boolean>) {
  if (isReadonlyDemo()) return
  try {
    localStorage.setItem(WIDGET_VISIBILITY_KEY, JSON.stringify(state))
    window.dispatchEvent(new CustomEvent(WIDGET_SYNC_EVENT))
  } catch { /* storage unavailable */ }
  announceDashboardCustomized()
}

function readWidgetOrder(): DashboardWidgetId[] {
  if (isReadonlyDemo()) return [...DEFAULT_WIDGET_ORDER]
  try {
    const raw = localStorage.getItem(WIDGET_ORDER_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    const valid = Array.isArray(parsed)
      ? parsed.filter(isValidWidgetId)
      : []
    const seen = new Set<DashboardWidgetId>()
    const out: DashboardWidgetId[] = []
    for (const id of valid) {
      if (!seen.has(id)) { out.push(id); seen.add(id) }
    }
    for (const id of DEFAULT_WIDGET_ORDER) {
      if (seen.has(id)) continue
      const defIdx = DEFAULT_WIDGET_ORDER.indexOf(id)
      let insertAt = out.length
      for (let i = defIdx - 1; i >= 0; i--) {
        const predIdx = out.indexOf(DEFAULT_WIDGET_ORDER[i])
        if (predIdx !== -1) { insertAt = predIdx + 1; break }
      }
      out.splice(insertAt, 0, id)
      seen.add(id)
    }
    return out
  } catch {
    return [...DEFAULT_WIDGET_ORDER]
  }
}

function writeWidgetOrder(order: DashboardWidgetId[]) {
  if (isReadonlyDemo()) return
  try {
    localStorage.setItem(WIDGET_ORDER_KEY, JSON.stringify(order))
    window.dispatchEvent(new CustomEvent(WIDGET_SYNC_EVENT))
  } catch { /* storage unavailable */ }
  announceDashboardCustomized()
}

function readWidgetColumns(): DashboardWidgetId[][] | null {
  if (isReadonlyDemo()) return null
  try {
    const raw = localStorage.getItem(WIDGET_COLUMNS_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed) || parsed.length !== 4) return null
    return parsed.map((col) => (Array.isArray(col) ? col.filter(isValidWidgetId) : []))
  } catch {
    return null
  }
}

function writeWidgetColumns(cols: DashboardWidgetId[][]) {
  if (isReadonlyDemo()) return
  try {
    localStorage.setItem(WIDGET_COLUMNS_KEY, JSON.stringify(cols))
  } catch { /* storage unavailable */ }
  announceDashboardCustomized()
}

const COLUMN_ROUND = [0, 3, 1, 2]

function distributeColumns(
  ids: DashboardWidgetId[],
  saved: DashboardWidgetId[][] | null,
): DashboardWidgetId[][] {
  if (!saved) {
    const c: DashboardWidgetId[][] = [[], [], [], []]
    ids.forEach((id, i) => c[COLUMN_ROUND[i % 4]].push(id))
    return c
  }
  const idSet = new Set(ids)
  const cols: DashboardWidgetId[][] = [0, 1, 2, 3].map((i) =>
    (saved[i] ?? []).filter((id) => idSet.has(id)),
  )
  const placed = new Set(cols.flat())
  for (const id of ids) {
    if (placed.has(id)) continue
    let shortest = 0
    for (let i = 1; i < 4; i++) if (cols[i].length < cols[shortest].length) shortest = i
    cols[shortest].push(id)
    placed.add(id)
  }
  return cols
}

function useDashboardWidgets() {
  const [order, setOrderState] = useState<DashboardWidgetId[]>(readWidgetOrder)
  const [visibility, setVisibilityState] = useState<Record<string, boolean>>(readWidgetVisibility)

  useEffect(() => {
    const sync = () => {
      setOrderState(readWidgetOrder())
      setVisibilityState(readWidgetVisibility())
    }
    window.addEventListener(WIDGET_SYNC_EVENT, sync)
    return () => window.removeEventListener(WIDGET_SYNC_EVENT, sync)
  }, [])

  const setOrder = useCallback(
    (
      next:
        | DashboardWidgetId[]
        | ((prev: DashboardWidgetId[]) => DashboardWidgetId[]),
    ) => {
      setOrderState((prev) => {
        const resolved = typeof next === 'function' ? next(prev) : next
        writeWidgetOrder(resolved)
        return resolved
      })
    },
    [],
  )
  const setVisibility = useCallback((next: Record<string, boolean>) => {
    setVisibilityState(next)
    writeWidgetVisibility(next)
  }, [])

  const isVisible = useCallback(
    (id: DashboardWidgetId) => {
      const meta = DASHBOARD_WIDGETS_META.find((w) => w.id === id)
      if (meta && !meta.toggleable) return true
      return visibility[id] !== false
    },
    [visibility],
  )

  return { order, visibility, setOrder, setVisibility, isVisible }
}


function WidgetToggle({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={[
        'relative inline-flex h-[22px] w-[38px] shrink-0 items-center rounded-full transition-colors duration-200',
        on ? 'bg-ink-50' : 'bg-[rgb(var(--overlay)/0.14)]',
      ].join(' ')}
    >
      <span
        className={[
          'absolute h-4 w-4 rounded-full transition-transform duration-200',
          on ? 'translate-x-[19px] bg-ink-950' : 'translate-x-[3px] bg-ink-300',
        ].join(' ')}
      />
    </span>
  )
}

function WidgetManagerModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useT()
  const { visibility, setVisibility, isVisible } = useDashboardWidgets()
  const dialogRef = useRef<HTMLDivElement>(null)
  useFocusTrap(dialogRef, open)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const toggleable = DASHBOARD_WIDGETS_META.filter((w) => w.toggleable)
  const shown = toggleable.filter((w) => isVisible(w.id)).length

  const setOne = (id: DashboardWidgetId, on: boolean) =>
    setVisibility({ ...visibility, [id]: on })
  const showAll = () => {
    const next = { ...visibility }
    toggleable.forEach((w) => {
      next[w.id] = true
    })
    setVisibility(next)
  }

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="wm-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 z-[65] bg-black/70 backdrop-blur-md"
          />
          <div className="pointer-events-none fixed inset-0 z-[70] flex items-center justify-center px-4">
            <motion.div
              key="wm-modal"
              ref={dialogRef}
              role="dialog"
              aria-modal="true"
              aria-label={t('dash.widgets.title')}
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 8 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-auto relative flex max-h-[80vh] w-full max-w-[440px] flex-col overflow-hidden rounded-2xl border border-[rgb(var(--overlay)/0.1)] bg-[var(--color-popover)] shadow-[0_40px_120px_-40px_rgba(0,0,0,0.85)]"
            >
              <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[rgb(var(--overlay)/0.18)] to-transparent" />

              <div className="flex items-start justify-between gap-3 px-6 pb-4 pt-6">
                <div className="min-w-0">
                  <h3 className="text-[17px] font-semibold tracking-tight text-ink-50">
                    {t('dash.widgets.title')}
                  </h3>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-ink-100">
                    {t('dash.widgets.subtitle')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={t('dash.widgets.done')}
                  className="-mr-1.5 -mt-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.06)] hover:text-ink-50"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-1">
                {toggleable.map((w) => {
                  const on = isVisible(w.id)
                  return (
                    <button
                      key={w.id}
                      type="button"
                      role="switch"
                      aria-checked={on}
                      onClick={() => setOne(w.id, !on)}
                      className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-[rgb(var(--overlay)/0.04)]"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-[13px] font-medium text-ink-50">{t(w.label)}</span>
                        <span className="block truncate text-[11.5px] text-ink-100">{t(w.hint)}</span>
                      </span>
                      <WidgetToggle on={on} />
                    </button>
                  )
                })}
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-[rgb(var(--overlay)/0.07)] px-6 py-4">
                <span className="font-mono text-[12px] text-ink-100">
                  {t('dash.widgets.shown', { n: shown, total: toggleable.length })}
                </span>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={showAll}
                    className="inline-flex h-9 items-center rounded-lg border border-[rgb(var(--overlay)/0.1)] bg-[rgb(var(--overlay)/0.02)] px-4 text-[13px] text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.06)] hover:text-ink-50"
                  >
                    {t('dash.widgets.showAll')}
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="inline-flex h-9 items-center rounded-lg bg-ink-50 px-4 text-[13px] font-medium text-ink-950 transition-colors hover:bg-white"
                  >
                    {t('dash.widgets.done')}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  )
}








export type PeriodId = 'today' | 'week' | 'month' | 'quarter' | 'year' | 'all' | 'custom'

// Localized month / weekday names via Intl — follow the active UI language.
function monthLong(loc: string, month: number): string {
  return new Date(2024, month, 1).toLocaleDateString(loc, { month: 'long' })
}
function monthShort(loc: string, month: number): string {
  return new Date(2024, month, 1).toLocaleDateString(loc, { month: 'short' })
}
function weekdaysMon(loc: string): string[] {
  // Jan 1 2024 is a Monday → Mon…Sun in the given locale.
  return Array.from({ length: 7 }, (_, i) =>
    new Date(2024, 0, 1 + i).toLocaleDateString(loc, { weekday: 'short' }),
  )
}
function capFirst(s: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s
}

const PERIOD_CHIPS: { id: Exclude<PeriodId, 'custom'>; key: string }[] = [
  { id: 'today',   key: 'period.today'   },
  { id: 'week',    key: 'period.week'    },
  { id: 'month',   key: 'period.month'   },
  { id: 'quarter', key: 'period.quarter' },
  { id: 'year',    key: 'period.year'    },
  { id: 'all',     key: 'period.all'     },
]

function calDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function calParseDate(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function computeRange(
  period: PeriodId,
  customRange: DateRange | null,
): DateRange | null {
  if (period === 'all') return null
  if (period === 'custom') return customRange
  const today = new Date()
  const y = today.getFullYear()
  const m = today.getMonth()
  if (period === 'today') {
    const key = calDateKey(today)
    return { from: key, to: key }
  }
  if (period === 'week') {
    const dow = (today.getDay() + 6) % 7
    const monday = new Date(y, m, today.getDate() - dow)
    const sunday = new Date(y, m, today.getDate() - dow + 6)
    return { from: calDateKey(monday), to: calDateKey(sunday) }
  }
  if (period === 'month') {
    const from = new Date(y, m, 1)
    const to = new Date(y, m + 1, 0)
    return { from: calDateKey(from), to: calDateKey(to) }
  }
  if (period === 'quarter') {
    const qStartMonth = Math.floor(m / 3) * 3
    const from = new Date(y, qStartMonth, 1)
    const to = new Date(y, qStartMonth + 3, 0)
    return { from: calDateKey(from), to: calDateKey(to) }
  }
  if (period === 'year') {
    const from = new Date(y, 0, 1)
    const to = new Date(y, 11, 31)
    return { from: calDateKey(from), to: calDateKey(to) }
  }
  return null
}

function daysLabel(loc: string, t: (k: string) => string, n: number): string {
  const cat = new Intl.PluralRules(loc).select(n)
  return `${n} ${t(`period.day.${cat}`)}`
}

function describeRange(
  range: DateRange | null,
  t: (k: string) => string,
  loc: string,
): string {
  if (!range) return t('period.allTime')
  const from = calParseDate(range.from)
  const to = calParseDate(range.to)
  const sameDay = range.from === range.to
  const sameMonth =
    from.getFullYear() === to.getFullYear() && from.getMonth() === to.getMonth()
  const sameYear = from.getFullYear() === to.getFullYear()
  const days =
    Math.round((to.getTime() - from.getTime()) / 86400000) + 1
  const dl = daysLabel(loc, t, days)

  const isFirstOfMonth = from.getDate() === 1
  const lastDayOfTo = new Date(to.getFullYear(), to.getMonth() + 1, 0).getDate()
  const isLastOfMonth = to.getDate() === lastDayOfTo
  if (isFirstOfMonth && isLastOfMonth && sameYear) {
    if (from.getMonth() === 0 && to.getMonth() === 11) {
      return `${from.getFullYear()} · ${dl}`
    }
    if (from.getMonth() % 3 === 0 && to.getMonth() === from.getMonth() + 2) {
      const q = Math.floor(from.getMonth() / 3) + 1
      return `Q${q} ${from.getFullYear()} · ${monthShort(loc, from.getMonth())}–${monthShort(loc, to.getMonth())} · ${dl}`
    }
    if (sameMonth) {
      return `${capFirst(monthLong(loc, from.getMonth()))} ${from.getFullYear()} · ${dl}`
    }
  }

  if (sameDay) {
    return `${from.getDate()} ${monthShort(loc, from.getMonth())} ${from.getFullYear()}`
  }
  let rangeText: string
  if (sameMonth) {
    rangeText = `${from.getDate()}–${to.getDate()} ${monthShort(loc, from.getMonth())} ${from.getFullYear()}`
  } else if (sameYear) {
    rangeText = `${from.getDate()} ${monthShort(loc, from.getMonth())} – ${to.getDate()} ${monthShort(loc, to.getMonth())} ${from.getFullYear()}`
  } else {
    rangeText = `${from.getDate()} ${monthShort(loc, from.getMonth())} ${from.getFullYear()} – ${to.getDate()} ${monthShort(loc, to.getMonth())} ${to.getFullYear()}`
  }
  return `${rangeText} · ${dl}`
}

export function DashboardCalendar({
  period,
  customRange,
  onPick,
}: {
  period: PeriodId
  customRange: DateRange | null
  onPick: (period: PeriodId, customRange?: DateRange | null) => void
}) {
  const { t, lang } = useT()
  const loc = localeOf(lang)
  const today = useMemo(() => new Date(), [])
  const todayKey = calDateKey(today)

  const [viewDate, setViewDate] = useState<Date>(
    () => new Date(today.getFullYear(), today.getMonth(), 1),
  )
  const [pendingStart, setPendingStart] = useState<string | null>(null)

  const year = viewDate.getFullYear()
  const month = viewDate.getMonth()
  const activeRange = useMemo(
    () => computeRange(period, customRange),
    [period, customRange],
  )

  const cells = useMemo(() => {
    const firstDow = (new Date(year, month, 1).getDay() + 6) % 7
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const out: Array<{ day: number; key: string } | null> = []
    for (let i = 0; i < firstDow; i++) out.push(null)
    for (let d = 1; d <= daysInMonth; d++) {
      out.push({ day: d, key: calDateKey(new Date(year, month, d)) })
    }
    while (out.length % 7 !== 0) out.push(null)
    return out
  }, [year, month])

  const stepMonth = (delta: number) =>
    setViewDate((v) => new Date(v.getFullYear(), v.getMonth() + delta, 1))

  const handleDayClick = (key: string) => {
    if (pendingStart) {
      const [from, to] = pendingStart <= key ? [pendingStart, key] : [key, pendingStart]
      onPick('custom', { from, to })
      setPendingStart(null)
    } else {
      onPick('custom', { from: key, to: key })
      setPendingStart(key)
    }
  }

  const handleChip = (chipId: Exclude<PeriodId, 'custom'>) => {
    onPick(chipId, null)
    setPendingStart(null)
  }

  const isCurrentMonth =
    today.getFullYear() === year && today.getMonth() === month

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <span className="text-[12.5px] font-medium tracking-[-0.005em] text-ink-100">{t('dash.calendar')}</span>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => stepMonth(-1)}
            className="flex h-6 w-6 items-center justify-center rounded-md text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.05)] hover:text-ink-50"
            aria-label={t('dash.prevMonth')}
          >
            <ChevronLeft size={13} />
          </button>
          <span className="px-1 text-[11px] uppercase tracking-widest text-ink-100">
            {capFirst(monthLong(loc, month))} {year}
          </span>
          <button
            type="button"
            onClick={() => stepMonth(1)}
            className="flex h-6 w-6 items-center justify-center rounded-md text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.05)] hover:text-ink-50"
            aria-label={t('dash.nextMonth')}
          >
            <ChevronRight size={13} />
          </button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-1">
        {PERIOD_CHIPS.map((chip) => {
          const active = period === chip.id
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => handleChip(chip.id)}
              className={[
                'rounded-md border px-2.5 py-1 text-[11px] transition-colors',
                active
                  ? 'bg-ink-50 text-ink-950'
                  : 'border-[rgb(var(--overlay)/0.06)] bg-[rgb(var(--overlay)/0.02)] text-ink-100 hover:border-[rgb(var(--overlay)/0.12)] hover:text-ink-100',
              ].join(' ')}
            >
              {t(chip.key)}
            </button>
          )
        })}
        {period === 'custom' && (
          <span className="ml-1 inline-flex items-center gap-1.5 rounded-md border border-[rgb(var(--overlay)/0.14)] bg-[rgb(var(--overlay)/0.04)] px-2.5 py-1 text-[11px] text-ink-100">
            <span className="h-1.5 w-1.5 rounded-[2px] bg-ink-300" />
            {t('dash.custom')}
          </span>
        )}
      </div>

      {!isCurrentMonth && (
        <button
          type="button"
          onClick={() =>
            setViewDate(new Date(today.getFullYear(), today.getMonth(), 1))
          }
          className="mt-3 inline-flex items-center gap-1 text-[10.5px] uppercase tracking-widest text-ink-100 transition-colors hover:text-ink-100"
        >
          {t('dash.toCurrentMonth')}
        </button>
      )}

      <div className="mt-4 grid grid-cols-7 gap-1 text-center text-[9.5px] uppercase tracking-widest text-ink-100">
        {weekdaysMon(loc).map((d, i) => (
          <span key={i} className={i >= 5 ? 'text-ink-100' : undefined}>
            {d}
          </span>
        ))}
      </div>

      <div className="mt-2 grid grid-cols-7 gap-1">
        {cells.map((cell, i) => {
          if (!cell) {
            return <div key={`pad-${i}`} className="h-9" />
          }
          const isToday = cell.key === todayKey
          const inRange =
            activeRange != null &&
            cell.key >= activeRange.from &&
            cell.key <= activeRange.to
          const isEdge =
            activeRange != null &&
            (cell.key === activeRange.from || cell.key === activeRange.to)
          const isPending = pendingStart === cell.key
          const dow = i % 7
          const isWeekend = dow >= 5

          let cls =
            'relative flex h-9 items-center justify-center rounded-md text-[12px] tabular-nums transition-all'
          if (isEdge || isPending) {
            cls += ' bg-ink-50 text-ink-950 font-medium'
          } else if (inRange) {
            cls += ' bg-[rgb(var(--overlay)/0.08)] text-ink-50'
          } else if (isToday) {
            cls += ' text-ink-50 font-medium ring-1 ring-[rgb(var(--overlay)/0.28)]'
          } else if (isWeekend) {
            cls += ' text-ink-100 hover:bg-[rgb(var(--overlay)/0.04)] hover:text-ink-100'
          } else {
            cls += ' text-ink-100 hover:bg-[rgb(var(--overlay)/0.04)] hover:text-ink-50'
          }

          return (
            <button
              key={cell.key}
              type="button"
              onClick={() => handleDayClick(cell.key)}
              className={cls}
              aria-label={`${cell.day} ${capFirst(monthLong(loc, month))} ${year}`}
              aria-pressed={inRange}
            >
              {cell.day}
            </button>
          )
        })}
      </div>

      <div className="mt-4 border-t border-[rgb(var(--overlay)/0.05)] pt-3">
        <div className="text-[9.5px] uppercase tracking-widest text-ink-100">
          {t('dash.activePeriod')}
        </div>
        <div className="mt-1 text-[12px] text-ink-100">
          {describeRange(activeRange, t, loc)}
        </div>
        {pendingStart && (
          <div className="mt-1 text-[10.5px] text-ink-100">
            {t('dash.pickSecondDay')}
          </div>
        )}
      </div>
    </>
  )
}
