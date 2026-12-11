import { useEffect, useState } from 'react'
import { getAuthSnapshot, watchAuth, type AppUser } from "../desktop/identity"
import { isReadonlyDemo } from '../lib/demoSession'

export function useAuth(): { user: AppUser | null; loading: boolean } {
  const initial = getAuthSnapshot()
  const [user, setUser] = useState<AppUser | null>(initial.user)
  const [loading, setLoading] = useState(!initial.resolved)

  useEffect(() => {
    if (isReadonlyDemo()) return
    return watchAuth((nextUser) => {
      setUser(nextUser)
      setLoading(false)
    })
  }, [])

  return isReadonlyDemo() ? { user: null, loading: false } : { user, loading }
}
