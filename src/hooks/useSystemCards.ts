import { useCallback, useEffect, useState } from 'react'
import {
  getCachedCollection,
  primeCachedDoc,
  removeCachedDoc,
  subscribeCollection,
} from "../desktop/documents"
import {
  deleteCard as deleteCardDoc,
  patchCard,
  saveCard,
  type SystemCard,
} from '../lib/systemCards'
import { DEMO_MODE, DEMO_SYSTEM_CARDS } from '../lib/demoData'
import { useAuth } from './useAuth'
import { isReadonlyDemo } from '../lib/demoSession'

function sortCards(cards: SystemCard[]): SystemCard[] {
  return [...cards].sort((a, b) => (a.order - b.order) || (a.createdAt - b.createdAt))
}

export interface SystemCardsApi {
  cards: SystemCard[]
  loaded: boolean
  create: (card: SystemCard) => Promise<void>
  update: (id: string, patch: Partial<SystemCard>) => Promise<void>
  remove: (id: string) => void
}

export function useSystemCards({ enabled = true }: { enabled?: boolean } = {}): SystemCardsApi {
  const { user, loading: authLoading } = useAuth()
  const [cards, setCards] = useState<SystemCard[]>(() =>
    sortCards(getCachedCollection<SystemCard>('systemCards') ?? []),
  )
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    if (!enabled) return
    if (authLoading) return
    if (!user) {
      setCards(isReadonlyDemo() ? sortCards(getCachedCollection<SystemCard>('systemCards') ?? []) : DEMO_MODE ? sortCards(DEMO_SYSTEM_CARDS) : [])
      setLoaded(true)
      return
    }
    return subscribeCollection<SystemCard>(
      'systemCards',
      (items) => {
        setLoaded(true)
        setCards(sortCards(items))
      },
      () => {
        setLoaded(true)
      },
    )
  }, [user, authLoading, enabled])

  const create = useCallback((card: SystemCard) => {
    if (isReadonlyDemo()) return Promise.resolve()
    setCards((prev) => sortCards([...prev, card]))
    primeCachedDoc('systemCards', card)
    return saveCard(card)
  }, [])

  const update = useCallback((id: string, patch: Partial<SystemCard>) => {
    if (isReadonlyDemo()) return Promise.resolve()
    setCards((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)))
    const cached = getCachedCollection<SystemCard>('systemCards')?.find((c) => c.id === id)
    if (cached) primeCachedDoc('systemCards', { ...cached, ...patch })
    return patchCard(id, patch)
  }, [])

  const remove = useCallback((id: string) => {
    if (isReadonlyDemo()) return
    setCards((prev) => prev.filter((c) => c.id !== id))
    removeCachedDoc('systemCards', id)
    void deleteCardDoc(id)
  }, [])

  return { cards, loaded, create, update, remove }
}
