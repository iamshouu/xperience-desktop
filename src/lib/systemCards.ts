import { removeDoc, upsertDoc } from "../desktop/documents"

export type BlockType =
  | 'heading'
  | 'text'
  | 'bullets'
  | 'numbered'
  | 'todo'
  | 'callout'
  | 'image'
  | 'divider'

export type HeadingLevel = 1 | 2 | 3

export interface TodoItem {
  text: string
  done: boolean
}

export interface Stroke {
  color: string
  size: number
  points: number[]
}

export interface Block {
  id: string
  type: BlockType
  text?: string
  level?: HeadingLevel
  items?: string[]
  todos?: TodoItem[]
  url?: string
  path?: string | null
  caption?: string
}

export interface SystemCard {
  id: string
  title: string
  cover: string | null
  coverPath: string | null
  accent: string | null
  content: string
  order: number
  createdAt: number
  blocks?: Block[]
  drawings?: Stroke[]
}

export const ACCENTS = ['#4DA3FF', '#10B981', '#E0A93D', '#E8836F', '#A78BFA', '#5fb8d4']

export const CARD_TEMPLATES = ['RULES', 'PAIRS', 'SETUPS', 'RM - RISK MANAGEMENT', 'TIME', 'PSYCHOLOGY']

export function newId(): string {
  return crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

const BLOCK_LABELS: Record<BlockType, string> = {
  heading: 'Заголовок',
  text: 'Текст',
  bullets: 'Маркированный список',
  numbered: 'Нумерованный список',
  todo: 'Чек-лист',
  callout: 'Выноска',
  image: 'Картинка',
  divider: 'Разделитель',
}

export function blockLabel(type: BlockType): string {
  return BLOCK_LABELS[type]
}

export function emptyBlock(type: BlockType, level: HeadingLevel = 1): Block {
  const block: Block = { id: newId(), type }
  if (type === 'heading') {
    block.text = ''
    block.level = level
  } else if (type === 'text' || type === 'callout') {
    block.text = ''
  } else if (type === 'bullets' || type === 'numbered') {
    block.items = ['']
  } else if (type === 'todo') {
    block.todos = [{ text: '', done: false }]
  }
  return block
}

export function newCard(order: number, title = ''): SystemCard {
  return {
    id: newId(),
    title,
    cover: null,
    coverPath: null,
    accent: ACCENTS[order % ACCENTS.length],
    content: '',
    order,
    createdAt: Date.now(),
  }
}

export async function saveCard(card: SystemCard): Promise<void> {
  await upsertDoc('systemCards', card.id, card)
}

export async function patchCard(id: string, patch: Partial<SystemCard>): Promise<void> {
  await upsertDoc('systemCards', id, patch)
}

export async function deleteCard(id: string): Promise<void> {
  await removeDoc('systemCards', id)
}

export function cardPreview(card: SystemCard): string {
  if (card.content) {
    const text = card.content
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&')
      .replace(/\s+/g, ' ')
      .trim()
    if (text) return text
  }
  for (const b of card.blocks ?? []) {
    if ((b.type === 'heading' || b.type === 'text' || b.type === 'callout') && b.text?.trim()) {
      return b.text.trim()
    }
    if ((b.type === 'bullets' || b.type === 'numbered') && b.items?.some((i) => i.trim())) {
      return b.items.filter((i) => i.trim()).join(' · ')
    }
    if (b.type === 'todo' && b.todos?.some((t) => t.text.trim())) {
      return b.todos.filter((t) => t.text.trim()).map((t) => t.text).join(' · ')
    }
  }
  return ''
}
