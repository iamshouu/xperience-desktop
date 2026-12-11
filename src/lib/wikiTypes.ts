export type WikiLanguage = 'ru' | 'en' | 'uk'

export interface ArticleContent {
  title: string
  summary: string
  body: string
}

export interface WikiArticleRow {
  id: string
  slug: string
  category: string
  icon: string
  content: Partial<Record<WikiLanguage, ArticleContent>>
  read_min: number
  kind: 'official' | 'community'
  lang: WikiLanguage | null
  author_id: string | null
  updated_at: string
}
