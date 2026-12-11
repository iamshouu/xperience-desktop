import { useCallback, useEffect, useState } from 'react'
import { getTheme, onThemeChange, setTheme as setThemeBase, type Theme } from '../lib/theme'

export function useTheme() {
  const [theme, setThemeState] = useState<Theme>(getTheme)

  useEffect(() => onThemeChange(() => setThemeState(getTheme())), [])

  const setTheme = useCallback((t: Theme) => setThemeBase(t), [])
  const toggle = useCallback(
    () => setThemeBase(getTheme() === 'dark' ? 'light' : 'dark'),
    [],
  )

  return { theme, setTheme, toggle }
}
