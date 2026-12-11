import type { Lang } from './i18n'
import { NOTE_TITLE_MAX_LENGTH, type Note, type NoteKind, type NoteReview } from './notes'
import type { ComputedTrade } from './trades'

export const NOTE_TEMPLATES: { id: NoteKind; title: Record<Lang, string>; description: Record<Lang, string> }[] = [
  { id: 'note', title: { ru: 'Свободная заметка', en: 'Blank note', uk: 'Вільна нотатка' }, description: { ru: 'Идея, наблюдение или правило — в своём формате.', en: 'An idea, observation or rule, in your own format.', uk: 'Ідея, спостереження або правило — у своєму форматі.' } },
  { id: 'trade-review', title: { ru: 'Разбор сделок', en: 'Trade review', uk: 'Розбір угод' }, description: { ru: 'От причины входа до одного конкретного улучшения.', en: 'From the reason for entry to one specific improvement.', uk: 'Від причини входу до одного конкретного покращення.' } },
  { id: 'session-plan', title: { ru: 'План сессии', en: 'Session plan', uk: 'План сесії' }, description: { ru: 'Сценарии, границы риска и чек-лист до первой сделки.', en: 'Scenarios, risk limits and a checklist before the first trade.', uk: 'Сценарії, межі ризику й чекліст до першої угоди.' } },
  { id: 'weekly-review', title: { ru: 'Итоги недели', en: 'Weekly review', uk: 'Підсумки тижня' }, description: { ru: 'Повторяющиеся ошибки, сильные решения и фокус на неделю.', en: 'Recurring mistakes, strong decisions and next week’s focus.', uk: 'Повторювані помилки, сильні рішення й фокус на тиждень.' } },
]

export function emptyNoteReview(): NoteReview {
  return { status: 'draft', setup: '', entryReason: '', execution: '', emotion: '', lesson: '', nextAction: '', processRating: null }
}

const templateCopy: Record<Lang, { session: string[]; checks: string[]; weekly: string[]; review: string[] }> = {
  ru: {
    session: ['Контекст рынка', 'Что происходит на старшем таймфрейме? Какие события сегодня важны?', 'Основной сценарий', 'При каких условиях я готов войти? Что отменит сценарий?', 'Альтернативный сценарий', 'Что я сделаю, если рынок пойдёт иначе?', 'Мои границы риска', 'Максимальный риск на сделку, лимит потерь и условие остановки сессии.', 'Перед первой сделкой'],
    checks: ['Проверены новости и время их выхода', 'Отмечены ключевые уровни', 'Сетап соответствует моим правилам', 'Риск и размер позиции рассчитаны', 'Состояние позволяет принимать решения'],
    weekly: ['Что получилось хорошо', 'Какие решения стоит повторить? Привяжи примеры сделок.', 'Повторяющийся паттерн', 'Какая ошибка или сильная сторона встречалась несколько раз?', 'Дисциплина и состояние', 'Как я соблюдал риск? Что влияло на качество решений?', 'Один фокус на следующую неделю', 'Сформулируй конкретное действие и способ проверить результат.'],
    review: ['Контекст и сетап', 'Что я видел на графике перед входом?', 'Вход и выход', 'Почему вошёл, где планировал выйти и как исполнил план?', 'Состояние и ошибки', 'Что повлияло на мои решения? Что можно улучшить?', 'Главный вывод', 'Какое правило я заберу в следующую сделку?', 'Скриншоты', 'График до входа и после выхода.'],
  },
  en: {
    session: ['Market context', 'What is happening on the higher timeframe? Which events matter today?', 'Main scenario', 'Under what conditions will I enter? What invalidates the scenario?', 'Alternative scenario', 'What will I do if the market moves differently?', 'My risk limits', 'Risk per trade, loss limit and the condition for ending the session.', 'Before the first trade'],
    checks: ['News and release times checked', 'Key levels marked', 'Setup meets my rules', 'Risk and position size calculated', 'My state supports clear decisions'],
    weekly: ['What worked well', 'Which decisions should I repeat? Link example trades.', 'Recurring pattern', 'Which mistake or strength appeared more than once?', 'Discipline and state', 'How did I respect risk? What influenced decision quality?', 'One focus for next week', 'Write a specific action and how you will check the result.'],
    review: ['Context and setup', 'What did I see on the chart before entering?', 'Entry and exit', 'Why did I enter, where did I plan to exit and how did I execute?', 'State and mistakes', 'What influenced my decisions? What can I improve?', 'Key lesson', 'Which rule will I take into my next trade?', 'Screenshots', 'Chart before entry and after exit.'],
  },
  uk: {
    session: ['Контекст ринку', 'Що відбувається на старшому таймфреймі? Які події сьогодні важливі?', 'Основний сценарій', 'За яких умов я готовий увійти? Що скасує сценарій?', 'Альтернативний сценарій', 'Що я зроблю, якщо ринок піде інакше?', 'Мої межі ризику', 'Максимальний ризик на угоду, ліміт втрат і умова завершення сесії.', 'Перед першою угодою'],
    checks: ['Перевірено новини та час їх виходу', 'Позначено ключові рівні', 'Сетап відповідає моїм правилам', 'Ризик і розмір позиції розраховано', 'Мій стан дозволяє приймати рішення'],
    weekly: ['Що вдалося добре', 'Які рішення варто повторити? Прив’яжи приклади угод.', 'Повторюваний патерн', 'Яка помилка чи сильна сторона зустрічалася кілька разів?', 'Дисципліна та стан', 'Як я дотримувався ризику? Що впливало на якість рішень?', 'Один фокус на наступний тиждень', 'Сформулюй конкретну дію та спосіб перевірити результат.'],
    review: ['Контекст і сетап', 'Що я бачив на графіку перед входом?', 'Вхід і вихід', 'Чому увійшов, де планував вийти та як виконав план?', 'Стан і помилки', 'Що вплинуло на мої рішення? Що можна покращити?', 'Головний висновок', 'Яке правило я візьму в наступну угоду?', 'Скриншоти', 'Графік до входу й після виходу.'],
  },
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function templateSections(copy: string[]): string {
  return copy.map((text, index) => index % 2 === 0 ? `<h2>${escapeHtml(text)}</h2>` : `<p><em>${escapeHtml(text)}</em></p><p></p>`).join('')
}

/** The selected section is metadata; it never inserts text or a review form. */
export function createBlankNote(kind: NoteKind, order: number, folderId: string | null): Note {
  const now = Date.now()
  return { id: globalThis.crypto.randomUUID(), folderId, kind, title: '', content: '', order, createdAt: now, updatedAt: now, tags: [], linkedTradeIds: [], pinned: false }
}

export function duplicateNotebookNote(source: Note, order: number, fallbackTitle: string, copySuffix: string): Note {
  const now = Date.now()
  const suffix = ` (${copySuffix.trim()})`
  const baseTitle = source.title.trim() || fallbackTitle.trim()
  const title = `${baseTitle.slice(0, Math.max(1, NOTE_TITLE_MAX_LENGTH - suffix.length)).trimEnd()}${suffix}`
    .slice(0, NOTE_TITLE_MAX_LENGTH)
  return {
    ...source,
    id: globalThis.crypto.randomUUID(),
    title,
    order,
    createdAt: now,
    updatedAt: now,
    pinned: Boolean(source.pinned),
    tags: source.tags ? [...source.tags] : [],
    linkedTradeIds: source.linkedTradeIds ? [...source.linkedTradeIds] : [],
    ...(source.review ? { review: { ...source.review } } : {}),
  }
}

/** Only note routes are allowed as a linked trade's return destination. */
export function noteReturnDestination(state: unknown): string | null {
  if (!state || typeof state !== 'object' || !('notesReturnTo' in state)) return null
  const target = state.notesReturnTo
  if (typeof target !== 'string' || !/^\/app\/notes(?:\/[^/?#\\]+)?(?:\?[^#\\]*)?$/.test(target)) return null
  return target
}

export function createNoteFromTemplate(kind: NoteKind, order: number, folderId: string | null, lang: Lang): Note {
  const copy = templateCopy[lang]
  const now = Date.now()
  let content = ''
  if (kind === 'trade-review') content = templateSections(copy.review)
  if (kind === 'weekly-review') content = templateSections(copy.weekly)
  if (kind === 'session-plan') {
    content = templateSections(copy.session) + '<ul data-type="taskList">' + copy.checks.map((item) => `<li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>${escapeHtml(item)}</p></div></li>`).join('') + '</ul>'
  }
  return {
    id: globalThis.crypto?.randomUUID?.() ?? `${now}-${Math.random().toString(36).slice(2, 11)}`,
    folderId, title: kind === 'note' ? '' : NOTE_TEMPLATES.find((item) => item.id === kind)!.title[lang], content, order, createdAt: now, updatedAt: now,
    kind, tags: [], linkedTradeIds: [], pinned: false,
    ...(kind === 'trade-review' ? { review: emptyNoteReview() } : {}),
  }
}

/** Preserve display casing while treating case/spacing variations as one tag. */
export function normalizeNoteTags(tags: string[]): string[] {
  const unique = new Map<string, string>()
  for (const value of tags) {
    const tag = value.replace(/^[\s#]+/, '').replace(/\s+/g, ' ').trim().slice(0, 64)
    const key = tag.normalize('NFKC').toLocaleLowerCase()
    if (tag && !unique.has(key)) unique.set(key, tag)
    if (unique.size >= 30) break
  }
  return [...unique.values()]
}

function decodeEntities(value: string): string {
  const named: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
  return value.replace(/&(#x[\da-f]+|#\d+|nbsp|amp|lt|gt|quot|apos);/gi, (original, entity: string) => {
    if (!entity.startsWith('#')) return named[entity.toLowerCase()] ?? original
    const numeric = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10)
    return numeric > 0 && numeric <= 0x10ffff ? String.fromCodePoint(numeric) : original
  })
}

function escapeMarkdownHtml(value: string): string {
  return value.replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

export function markdownInlineText(value: unknown): string {
  const text = typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ? String(value) : ''
  return escapeMarkdownHtml(text).replace(/\s+/g, ' ').trim()
}

export function notePlainText(content: string): string {
  return decodeEntities(content.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()
}

export interface NoteFilterOptions {
  query?: string
  kind?: NoteKind
  tag?: string
  folderId?: string | null
  pinnedOnly?: boolean
  sort?: 'updated' | 'title' | 'created'
}

export function filterNotebookNotes(notes: Note[], options: NoteFilterOptions, trades: ComputedTrade[] = []): Note[] {
  const words = (options.query ?? '').trim().toLocaleLowerCase().split(/\s+/).filter(Boolean)
  const tradeMap = new Map(trades.map((trade) => [trade.id, trade]))
  const tag = options.tag?.toLocaleLowerCase()
  return notes.filter((note) => {
    if (options.folderId !== undefined && note.folderId !== options.folderId) return false
    if (options.kind && (note.kind ?? 'note') !== options.kind) return false
    if (options.pinnedOnly && !note.pinned) return false
    const linked = (note.linkedTradeIds ?? []).flatMap((id) => tradeMap.has(id) ? [tradeMap.get(id)!] : [])
    const allTags = [...(note.tags ?? []), ...linked.flatMap((trade) => trade.tags ?? [])]
    if (tag && !allTags.some((value) => value.toLocaleLowerCase() === tag)) return false
    if (!words.length) return true
    const haystack = [note.title, notePlainText(note.content), ...allTags,
      ...linked.flatMap((trade) => [trade.symbol, trade.setup, trade.date]),
      ...(note.review ? Object.values(note.review).filter((value) => typeof value === 'string') : []),
    ].join(' ').toLocaleLowerCase()
    return words.every((word) => haystack.includes(word))
  }).sort((a, b) => {
    const pinned = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned))
    if (pinned) return pinned
    if (options.sort === 'title') return a.title.localeCompare(b.title) || a.id.localeCompare(b.id)
    if (options.sort === 'created') return b.createdAt - a.createdAt || a.id.localeCompare(b.id)
    return b.updatedAt - a.updatedAt || b.createdAt - a.createdAt || a.id.localeCompare(b.id)
  })
}

export function canCompleteNoteReview(review: NoteReview, linkedTrades: number): boolean {
  return linkedTrades > 0 && Boolean(review.lesson.trim()) && Boolean(review.nextAction.trim())
}

export function noteReviewProgress(review: NoteReview, linkedTrades: number): { completed: number; total: number } {
  const fields: (keyof NoteReview)[] = ['setup', 'entryReason', 'execution', 'emotion', 'lesson', 'nextAction']
  const completed = fields.filter((key) => String(review[key] ?? '').trim()).length
    + Number(review.processRating !== null) + Number(linkedTrades > 0)
  return { completed, total: fields.length + 2 }
}

function safeMarkdownUrl(raw: string): string | null {
  const url = decodeEntities(raw).trim()
  return /^(https?:\/\/|mailto:|\/(?!\/)|#)/i.test(url) ? url.replace(/\s/g, '%20').replace(/\(/g, '%28').replace(/\)/g, '%29') : null
}

export function noteAsMarkdown(note: Note): string {
  let content = note.content.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
  content = content.replace(/<label\b[^>]*>[\s\S]*?<\/label>/gi, ' ')
    .replace(/<img\b[^>]*>/gi, (tag) => {
      const source = tag.match(/\bsrc=["']([^"']+)["']/i)?.[1]
      const url = source ? safeMarkdownUrl(source) : null
      const alt = decodeEntities(tag.match(/\balt=["']([^"']*)["']/i)?.[1] ?? 'Image').replaceAll('[', '').replaceAll(']', '')
      return url ? `\n![${alt}](${url})\n` : ' '
    })
    .replace(/<a\b[^>]*href=["']([^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, href: string, label: string) => {
      const url = safeMarkdownUrl(href)
      const text = notePlainText(label).replaceAll('[', '').replaceAll(']', '')
      return url ? `[${text}](${url})` : text
    })
    .replace(/<h([1-6])\b[^>]*>/gi, (_, depth: string) => `\n\n${'#'.repeat(Number(depth))} `)
    .replace(/<\/h[1-6]>/gi, '\n\n')
    .replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi, '**$2**')
    .replace(/<(em|i)\b[^>]*>([\s\S]*?)<\/\1>/gi, '*$2*')
    .replace(/<(s|strike)\b[^>]*>([\s\S]*?)<\/\1>/gi, '~~$2~~')
    .replace(/<pre\b[^>]*>([\s\S]*?)<\/pre>/gi, (_, code: string) => `\n\n\`\`\`\n${code.replace(/<[^>]*>/g, ' ').trim()}\n\`\`\`\n\n`)
    .replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, '`$1`')
    .replace(/<li\b([^>]*)>/gi, (_, attrs: string) => /data-type=["']taskItem["']/i.test(attrs) ? `\n- [${/data-checked=["']true["']/i.test(attrs) ? 'x' : ' '}] ` : '\n- ')
    .replace(/<blockquote\b[^>]*>/gi, '\n\n> ')
    .replace(/<hr\b[^>]*>/gi, '\n\n---\n\n')
    .replace(/<br\b[^>]*>/gi, '\n')
    .replace(/<\/(p|div|ul|ol|blockquote)>/gi, '\n\n')
    .replace(/<[^>]*>/g, ' ')
  // Collapse separators in prose while preserving indentation in fenced code.
  content = content.split(/(```[\s\S]*?```)/g)
    .map((part, index) => index % 2 ? part : part.replace(/[ \t]{2,}/g, ' ')).join('')
  content = escapeMarkdownHtml(decodeEntities(content))
    .replace(/^(- \[[ x]\]) +/gm, '$1 ')
    .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
  const sections = [`# ${markdownInlineText(note.title) || 'Untitled note'}`]
  if (note.tags?.length) sections.push(`Tags: ${normalizeNoteTags(note.tags).map((tag) => `#${markdownInlineText(tag)}`).join(' ')}`)
  if (note.linkedTradeIds?.length) sections.push(`Linked trades: ${note.linkedTradeIds.map(markdownInlineText).join(', ')}`)
  if (note.review) {
    sections.push(`## Trade review\n\nStatus: ${note.review.status === 'done' ? 'Completed' : 'Draft'}`)
    if (note.review.processRating !== null) sections.push(`Decision quality: ${note.review.processRating}/5`)
    const fields: { key: keyof NoteReview; title: string }[] = [
      { key: 'setup', title: 'Setup and context' }, { key: 'entryReason', title: 'Entry thesis' },
      { key: 'execution', title: 'Execution' }, { key: 'emotion', title: 'Emotional state' },
      { key: 'lesson', title: 'Key lesson' }, { key: 'nextAction', title: 'Next action' },
    ]
    for (const field of fields) {
      const value = escapeMarkdownHtml(String(note.review[field.key] ?? '')).trim()
      if (value) sections.push(`### ${field.title}\n\n${value}`)
    }
  }
  if (content) sections.push(content)
  return sections.join('\n\n') + '\n'
}
