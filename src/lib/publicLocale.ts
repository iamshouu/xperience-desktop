import { createContext, useContext } from 'react'
type SeoLanguage = 'en' | 'ru' | 'uk'

export const PublicLocaleContext = createContext<{ lang: SeoLanguage; setLang: (lang: SeoLanguage) => void } | null>(null)
export function usePublicLocale() { return useContext(PublicLocaleContext) }
