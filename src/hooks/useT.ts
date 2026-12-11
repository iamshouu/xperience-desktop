import { useCallback, useEffect, useState } from 'react'
import { usePublicLocale } from '../lib/publicLocale'
import {
  getLang,
  onLangChange,
  setLang as setLangBase,
  translate,
  type Lang,
} from '../lib/i18n'

export function useT() {
  const publicLocale = usePublicLocale()
  const [storedLang, setLangState] = useState<Lang>(getLang)
  const lang = publicLocale?.lang ?? storedLang

  useEffect(() => onLangChange(() => setLangState(getLang())), [])

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>) =>
      translate(lang, key, vars),
    [lang],
  )

  const setLang = useCallback((l: Lang) => setLangBase(l), [])

  return { t, lang, setLang: publicLocale?.setLang ?? setLang }
}
