import { useEffect, useState } from 'react'
import { getActiveAccount, onActiveAccountChange, setActiveAccount } from '../lib/activeAccount'

export function useActiveAccount(): [string | null, (id: string | null) => void] {
  const [id, setId] = useState<string | null>(getActiveAccount)
  useEffect(() => onActiveAccountChange(() => setId(getActiveAccount())), [])
  return [id, setActiveAccount]
}
