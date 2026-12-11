import { useMemo } from 'react'
import { useTrades } from './useTrades'
import { useAccounts } from './useAccounts'
import { useProfile } from './useProfile'
import { type CapitalCtx } from '../lib/analysisReview'
import {
  capitalValue,
  currentTradingCapital,
  isAccountIncludedInAnalytics,
  type Account,
} from '../lib/accounts'
import type { ComputedTrade } from '../lib/trades'
import type { Currency } from '../lib/profile'

export interface AnalyticsScope {
  trades: ComputedTrade[]
  ctx: CapitalCtx
  inWork: Account[]
  scoped: boolean
  accountById: Map<string, Account>
  currency: Currency
}

export function useAnalyticsScope(): AnalyticsScope {
  const all = useTrades()
  const accounts = useAccounts()
  const [profile] = useProfile()

  const inWork = useMemo(
    () => accounts.filter(isAccountIncludedInAnalytics),
    [accounts],
  )
  // Once an account exists, demo-account trades stay out of real analytics even
  // when it is the only account. Failed accounts remain here as history.
  const scoped = accounts.length > 0

  const accountById = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts])

  const trades = useMemo(() => {
    if (!scoped) return all
    return all.filter((trade) => {
      if (trade.accountId == null) return true
      const account = accountById.get(trade.accountId)
      // Keep historical trades when their account record is no longer present.
      // Known demo accounts remain outside real-account analytics.
      return account == null || isAccountIncludedInAnalytics(account)
    })
  }, [accountById, all, scoped])

  const ctx = useMemo<CapitalCtx>(
    () => ({
      capitalFor: (t) => capitalValue(
        (t.accountId != null ? accountById.get(t.accountId)?.capital : undefined) ?? profile.capital,
      ),
      totalCapital: currentTradingCapital(accounts, profile.capital),
    }),
    [accountById, accounts, profile.capital],
  )

  return { trades, ctx, inWork, scoped, accountById, currency: profile.currency }
}
