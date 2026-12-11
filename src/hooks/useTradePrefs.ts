import { useCallback, useEffect, useState } from 'react'
import { subscribeDoc } from "../desktop/documents"
import { catchWrite } from '../lib/reportError'
import { readSensitiveCache, removeSensitiveCache, writeSensitiveCache } from '../lib/authPersistence'
import {
  DEFAULT_TRADE_PREFS,
  updateTradePrefs,
  type TradeFieldPrefs,
} from '../lib/tradePrefs'
import { useAuth } from './useAuth'
import { isReadonlyDemo } from '../lib/demoSession'

const LS_KEY = 'x-perience:tradeprefs-cache'

function readCache(): { uid: string; prefs: TradeFieldPrefs } | null {
  try {
    const raw = readSensitiveCache(LS_KEY)
    return raw ? (JSON.parse(raw) as { uid: string; prefs: TradeFieldPrefs }) : null
  } catch {
    return null
  }
}
function writeCache(uid: string, prefs: TradeFieldPrefs): void {
  writeSensitiveCache(LS_KEY, JSON.stringify({ uid, prefs }))
}
function clearCache(): void {
  removeSensitiveCache(LS_KEY)
}

let _cache = readCache()

export function useTradePrefs(): [TradeFieldPrefs, (patch: Partial<TradeFieldPrefs>) => void] {
  const { user, loading } = useAuth()
  const [prefs, setPrefs] = useState<TradeFieldPrefs>(() =>
    !isReadonlyDemo() && _cache?.prefs ? { ...DEFAULT_TRADE_PREFS, ..._cache.prefs } : DEFAULT_TRADE_PREFS,
  )

  useEffect(() => {
    if (loading) return
    if (isReadonlyDemo()) return
    if (!user) {
      _cache = null
      clearCache()
      setPrefs(DEFAULT_TRADE_PREFS)
      return
    }
    if (_cache?.uid === user.uid) setPrefs({ ...DEFAULT_TRADE_PREFS, ..._cache.prefs })
    else setPrefs(DEFAULT_TRADE_PREFS)
    return subscribeDoc<TradeFieldPrefs>('settings', 'tradePrefs', (data) => {
      const next = { ...DEFAULT_TRADE_PREFS, ...(data ?? {}) }
      _cache = { uid: user.uid, prefs: next }
      writeCache(user.uid, next)
      setPrefs(next)
    })
  }, [user, loading])

  const update = useCallback(
    (patch: Partial<TradeFieldPrefs>) => {
      if (isReadonlyDemo()) return
      setPrefs((prev) => {
        const next = { ...prev, ...patch }
        if (user) {
          _cache = { uid: user.uid, prefs: next }
          writeCache(user.uid, next)
        }
        return next
      })
      updateTradePrefs(patch).catch(catchWrite('tradePrefs.update'))
    },
    [user],
  )

  return [prefs, update]
}
