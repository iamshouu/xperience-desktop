import { useCallback, useEffect, useState } from 'react'
import {
  getCachedCollection,
  primeCachedDoc,
  removeCachedDoc,
  subscribeCollection,
} from "../desktop/documents"
import {
  deletePlan as deletePlanDoc,
  normalizePlan,
  patchPlan,
  savePlan,
  type TradingPlan,
} from '../lib/tradingPlans'
import { DEMO_MODE, DEMO_TRADING_PLANS } from '../lib/demoData'
import { catchWrite } from '../lib/reportError'
import { useAuth } from './useAuth'
import { isReadonlyDemo } from '../lib/demoSession'

function sortPlans(plans: TradingPlan[]): TradingPlan[] {
  return [...plans]
    .map(normalizePlan)
    .sort((a, b) => (a.dateFrom < b.dateFrom ? 1 : a.dateFrom > b.dateFrom ? -1 : b.createdAt - a.createdAt))
}

export interface TradingPlansApi {
  plans: TradingPlan[]
  loaded: boolean
  create: (plan: TradingPlan) => Promise<void>
  update: (id: string, patch: Partial<TradingPlan>) => void
  remove: (plan: TradingPlan) => Promise<void>
}

export function useTradingPlans(): TradingPlansApi {
  const { user, loading: authLoading } = useAuth()
  const [plans, setPlans] = useState<TradingPlan[]>(() => {
    const cached = getCachedCollection<TradingPlan>('tradingPlans')
    return cached ? sortPlans(cached) : []
  })
  const [loaded, setLoaded] = useState(
    () => getCachedCollection('tradingPlans') != null,
  )

  useEffect(() => {
    if (authLoading) return
    if (!user) {
      setPlans(isReadonlyDemo() ? sortPlans(getCachedCollection<TradingPlan>('tradingPlans') ?? []) : DEMO_MODE ? sortPlans(DEMO_TRADING_PLANS) : [])
      setLoaded(true)
      return
    }
    return subscribeCollection<TradingPlan>(
      'tradingPlans',
      (items) => {
        setPlans(sortPlans(items))
        setLoaded(true)
      },
      () => setLoaded(true),
    )
  }, [user, authLoading])

  const create = useCallback((plan: TradingPlan) => {
    if (isReadonlyDemo()) return Promise.resolve()
    setPlans((prev) => sortPlans([...prev, plan]))
    primeCachedDoc('tradingPlans', plan)
    return savePlan(plan)
  }, [])

  const update = useCallback((id: string, patch: Partial<TradingPlan>) => {
    if (isReadonlyDemo()) return
    setPlans((prev) => sortPlans(prev.map((p) => (p.id === id ? { ...p, ...patch } : p))))
    const cached = getCachedCollection<TradingPlan>('tradingPlans')?.find((p) => p.id === id)
    if (cached) primeCachedDoc('tradingPlans', { ...cached, ...patch })
    patchPlan(id, patch).catch(catchWrite('plans.update'))
  }, [])

  const remove = useCallback(async (plan: TradingPlan) => {
    if (isReadonlyDemo()) return
    await deletePlanDoc(plan)
    setPlans((prev) => prev.filter((p) => p.id !== plan.id))
    removeCachedDoc('tradingPlans', plan.id)
  }, [])

  return { plans, loaded, create, update, remove }
}
