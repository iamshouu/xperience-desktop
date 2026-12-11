import { removeDoc, upsertDoc } from "../desktop/documents"
import { assertJournalWritable } from './demoSession'
import { reportWriteError } from './reportError'

export type AccountStatus =
  | 'live'
  | 'funded'
  | 'demo'
  | 'in-progress'
  | 'pending-payout'
  | 'failed'
  | 'archived'

/** All statuses shown in the account editor and quick status picker. */
export const ACCOUNT_STATUSES: readonly AccountStatus[] = [
  'live',
  'funded',
  'in-progress',
  'demo',
  'failed',
  'archived',
]

/**
 * A capital figure in an account is its allocation / starting balance, not
 * necessarily money that is currently available to trade. Keep this rule in
 * one place so a failed prop account cannot inflate aggregate capital.
 */
const CAPITAL_ACTIVE_STATUSES = new Set<AccountStatus>([
  'live',
  'funded',
  'in-progress',
  'pending-payout',
])

export type AccountCapitalLike = {
  status?: AccountStatus | null
  capital?: number | string | null
}

export function capitalValue(value: number | string | null | undefined): number {
  const capital = Number(value)
  return Number.isFinite(capital) && capital > 0 ? capital : 0
}

/** A missing status is treated as active to keep legacy account records valid. */
export function isAccountCapitalActive(status: AccountStatus | null | undefined): boolean {
  return status == null || CAPITAL_ACTIVE_STATUSES.has(status)
}

/** Failed and archived accounts remain historical records and cannot receive new trades. */
export function isAccountOpenForTrading(account: Pick<Account, 'status'>): boolean {
  return account.status !== 'failed' && account.status !== 'archived'
}

/** Demo results are intentionally kept out of the real-account analytics scope. */
export function isAccountIncludedInAnalytics(account: Pick<Account, 'status'>): boolean {
  return account.status !== 'demo'
}

export function totalActiveAccountCapital(accounts: readonly AccountCapitalLike[]): number {
  return accounts.reduce(
    (total, account) => total + (isAccountCapitalActive(account.status) ? capitalValue(account.capital) : 0),
    0,
  )
}

/**
 * Profile capital is only a fallback before an account exists. Once accounts
 * exist, an all-failed portfolio correctly reports zero available capital.
 */
export function currentTradingCapital(
  accounts: readonly AccountCapitalLike[],
  profileCapital: number | string | null | undefined,
): number {
  return accounts.length > 0 ? totalActiveAccountCapital(accounts) : capitalValue(profileCapital)
}

export interface Payout {
  id: string
  amount: number
  date: string
  note?: string
}

export interface Account {
  id: string
  name: string
  status: AccountStatus
  capital: number
  payouts: Payout[]
  createdAt: number
  source?: 'manual' | 'exchange'
  exchange?: string
  connectionId?: string
  broker?: string
}

function newId(): string {
  return crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

type OverlayListener = () => void
const _added = new Map<string, Account>()
const _confirmedAdds = new Map<string, Account>()
const _patches = new Map<string, Partial<Account>>()
const _removed = new Set<string>()
const _seenRemoteAccountIds = new Set<string>()
let _remoteAccountUserId: string | null = null
const _overlayListeners = new Set<OverlayListener>()
function emitOverlay() {
  _overlayListeners.forEach((l) => l())
}

export function clearAccountOverlay(): void {
  if (
    _added.size === 0
    && _confirmedAdds.size === 0
    && _patches.size === 0
    && _removed.size === 0
    && _seenRemoteAccountIds.size === 0
    && _remoteAccountUserId === null
  ) return
  _added.clear()
  _confirmedAdds.clear()
  _patches.clear()
  _removed.clear()
  _seenRemoteAccountIds.clear()
  _remoteAccountUserId = null
  emitOverlay()
}

export function subscribeAccountOverlay(listener: OverlayListener): () => void {
  _overlayListeners.add(listener)
  return () => {
    _overlayListeners.delete(listener)
  }
}

export function applyAccountOverlay(base: Account[]): Account[] {
  if (_added.size === 0 && _confirmedAdds.size === 0 && _patches.size === 0 && _removed.size === 0) return base
  const byId = new Map(base.map((a) => [a.id, a]))
  for (const [id, a] of _added) {
    const cur = byId.get(id)
    byId.set(id, cur ? { ...cur, ...a } : a)
  }
  for (const [id, account] of _confirmedAdds) {
    if (!byId.has(id)) byId.set(id, account)
  }
  for (const [id, patch] of _patches) {
    const cur = byId.get(id)
    if (cur) byId.set(id, { ...cur, ...patch })
  }
  for (const id of _removed) byId.delete(id)
  return [...byId.values()]
}

export function reconcileAddedAccounts(accounts: readonly Account[], userId: string): void {
  if (_remoteAccountUserId !== userId) {
    _seenRemoteAccountIds.clear()
    _remoteAccountUserId = userId
  }
  for (const account of accounts) {
    _seenRemoteAccountIds.add(account.id)
    _added.delete(account.id)
    _confirmedAdds.delete(account.id)
  }
}

function patchPayoutsOverlay(id: string, payouts: Payout[]) {
  if (_added.has(id)) _added.set(id, { ..._added.get(id)!, payouts })
  else _patches.set(id, { ...(_patches.get(id) ?? {}), payouts })
  emitOverlay()
}

export async function addAccount(
  input: Omit<Account, 'id' | 'createdAt' | 'payouts'>,
  options: {
    optimistic?: boolean
  } = {},
): Promise<Account> {
  assertJournalWritable()
  const account: Account = {
    ...input,
    payouts: [],
    id: newId(),
    createdAt: Date.now(),
  }
  const optimistic = options.optimistic !== false
  if (optimistic) {
    _added.set(account.id, account)
    emitOverlay()
  }
  try {
    await upsertDoc('accounts', account.id, account)
  } catch (e) {
    if (optimistic) {
      _added.delete(account.id)
      emitOverlay()
    }
    throw e
  }
  if (!optimistic) {
    // A confirmed account bridges the gap until the authoritative realtime
    // snapshot arrives. It never overwrites a remote account with the same id.
    if (!_seenRemoteAccountIds.has(account.id)) _confirmedAdds.set(account.id, account)
    emitOverlay()
  }
  return account
}

export async function updateAccount(id: string, patch: Partial<Account>): Promise<void> {
  assertJournalWritable()
  if (_added.has(id)) _added.set(id, { ..._added.get(id)!, ...patch })
  else _patches.set(id, { ...(_patches.get(id) ?? {}), ...patch })
  emitOverlay()
  try {
    await upsertDoc('accounts', id, patch)
  } catch (e) {
    reportWriteError('update account', e)
  }
}

export async function deleteAccount(id: string): Promise<void> {
  assertJournalWritable()
  const added = _added.get(id)
  const confirmed = _confirmedAdds.get(id)
  const patch = _patches.get(id)
  _added.delete(id)
  _confirmedAdds.delete(id)
  _patches.delete(id)
  _removed.add(id)
  emitOverlay()
  try {
    await removeDoc('accounts', id)
  } catch (e) {
    _removed.delete(id)
    if (added) _added.set(id, added)
    if (confirmed) _confirmedAdds.set(id, confirmed)
    if (patch) _patches.set(id, patch)
    emitOverlay()
    throw e
  }
}

export async function addPayout(
  account: Account,
  payout: Omit<Payout, 'id'>,
): Promise<Payout> {
  const newPayout: Payout = { ...payout, id: newId() }
  const nextPayouts = [...(account.payouts ?? []), newPayout]
  patchPayoutsOverlay(account.id, nextPayouts)
  try {
    await upsertDoc('accounts', account.id, { payouts: nextPayouts })
  } catch (e) {
    reportWriteError('add payout', e)
  }
  return newPayout
}

export async function deletePayout(account: Account, payoutId: string): Promise<void> {
  const nextPayouts = (account.payouts ?? []).filter((p) => p.id !== payoutId)
  patchPayoutsOverlay(account.id, nextPayouts)
  try {
    await upsertDoc('accounts', account.id, { payouts: nextPayouts })
  } catch (e) {
    reportWriteError('delete payout', e)
  }
}
