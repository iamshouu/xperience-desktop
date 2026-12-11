import { useCallback, useEffect, useRef, useState } from 'react'
import {
  getCachedCollection,
  primeCachedDoc,
  removeCachedDoc,
  removeDoc,
  subscribeCollection,
  upsertDoc,
} from "../desktop/documents"
import { useAuth } from './useAuth'
import { catchWrite } from '../lib/reportError'
import { DEMO_MODE } from '../lib/demoData'
import { assertJournalWritable, isReadonlyDemo } from '../lib/demoSession'
import type { Analysis } from '../lib/analysisReview'

const COLLECTION = 'analyses'

function sortAnalyses(items: Analysis[]): Analysis[] {
  return [...items].sort((a, b) => b.createdAt - a.createdAt)
}

export interface AnalysesApi {
  analyses: Analysis[]
  loaded: boolean
  create: (a: Analysis) => Promise<void>
  update: (id: string, patch: Partial<Analysis>) => Promise<void>
  remove: (id: string) => void
}

export function useAnalyses(): AnalysesApi {
  const { user, loading: authLoading } = useAuth()
  const localDemo = DEMO_MODE && !user
  const writeQueues = useRef(new Map<string, Promise<void>>())
  const deletedIds = useRef(new Set<string>())
  const [analyses, setAnalyses] = useState<Analysis[]>(() => {
    const cached = getCachedCollection<Analysis>(COLLECTION)
    return cached ? sortAnalyses(cached) : []
  })
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    if (authLoading) return
    if (!user) {
      let active = true
      queueMicrotask(() => {
        if (!active) return
        setAnalyses(isReadonlyDemo() || DEMO_MODE ? sortAnalyses(getCachedCollection<Analysis>(COLLECTION) ?? []) : [])
        setLoaded(true)
      })
      return () => { active = false }
    }
    let active = true
    queueMicrotask(() => {
      if (active) setAnalyses(sortAnalyses(getCachedCollection<Analysis>(COLLECTION) ?? []))
    })
    const unsubscribe = subscribeCollection<Analysis>(
      COLLECTION,
      (items) => {
        setLoaded(true)
        setAnalyses(sortAnalyses(items))
      },
      () => setLoaded(true),
    )
    return () => {
      active = false
      unsubscribe()
    }
  }, [user, authLoading])

  const enqueueWrite = useCallback((id: string, write: () => Promise<void>) => {
    const previous = writeQueues.current.get(id) ?? Promise.resolve()
    const next = previous.catch(() => undefined).then(write)
    writeQueues.current.set(id, next)
    const cleanup = () => {
      if (writeQueues.current.get(id) === next) writeQueues.current.delete(id)
    }
    void next.then(cleanup, cleanup)
    return next
  }, [])

  const create = useCallback((a: Analysis) => {
    assertJournalWritable()
    deletedIds.current.delete(a.id)
    setAnalyses((prev) => sortAnalyses([...prev, a]))
    primeCachedDoc(COLLECTION, a)
    if (localDemo) return Promise.resolve()
    return enqueueWrite(a.id, () => upsertDoc(COLLECTION, a.id, a)).catch((error) => {
      setAnalyses((prev) => prev.filter((item) => item.id !== a.id))
      removeCachedDoc(COLLECTION, a.id)
      throw error
    })
  }, [enqueueWrite, localDemo])

  const update = useCallback((id: string, patch: Partial<Analysis>) => {
    assertJournalWritable()
    if (deletedIds.current.has(id)) return Promise.resolve()
    setAnalyses((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)))
    const cached = getCachedCollection<Analysis>(COLLECTION)?.find((a) => a.id === id)
    if (cached) primeCachedDoc(COLLECTION, { ...cached, ...patch })
    if (localDemo) return Promise.resolve()
    return enqueueWrite(id, () => upsertDoc(COLLECTION, id, patch))
  }, [enqueueWrite, localDemo])

  const remove = useCallback((id: string) => {
    assertJournalWritable()
    deletedIds.current.add(id)
    setAnalyses((prev) => prev.filter((a) => a.id !== id))
    removeCachedDoc(COLLECTION, id)
    if (localDemo) return
    void enqueueWrite(id, () => removeDoc(COLLECTION, id)).catch(catchWrite('analyses.remove'))
  }, [enqueueWrite, localDemo])

  return { analyses, loaded, create, update, remove }
}
