import { removeDoc, upsertDoc } from "../desktop/documents"

export interface NoteFolder {
  parentId?: string | null
  id: string
  name: string
  color: string
  order: number
  createdAt: number
}

export type NoteKind = 'note' | 'trade-review' | 'session-plan' | 'weekly-review'

export interface NoteReview {
  status: 'draft' | 'done'
  setup: string
  entryReason: string
  execution: string
  emotion: string
  lesson: string
  nextAction: string
  processRating: number | null
}

export interface Note {
  id: string
  folderId: string | null
  title: string
  content: string
  order: number
  createdAt: number
  updatedAt: number
  kind?: NoteKind
  tags?: string[]
  linkedTradeIds?: string[]
  pinned?: boolean
  review?: NoteReview
}

export const NOTE_TITLE_MAX_LENGTH = 180
export const NOTE_CONTENT_MAX_LENGTH = 2_000_000
export const NOTE_REVIEW_FIELD_MAX_LENGTH = 6_000
export const NOTE_LINKED_TRADE_LIMIT = 500
export const FOLDER_NAME_MAX_LENGTH = 40

export const FOLDER_COLORS = [
  '#4DA3FF',
  '#10B981',
  '#A78BFA',
  '#5FB8D4',
  '#E8836F',
  '#E0A93D',
  '#F472B6',
  '#94A3B8',
]

function recordOf(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null
}

function boundedString(value: unknown, maximum: number): string {
  return typeof value === 'string' ? value.slice(0, maximum) : ''
}

function safeOrder(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, Math.trunc(value)))
    : 0
}

function safeTimestamp(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.min(Number.MAX_SAFE_INTEGER, value)
    : 0
}

function normalizeStringList(value: unknown, maximumItems: number, maximumLength: number): string[] {
  if (!Array.isArray(value)) return []
  const unique = new Map<string, string>()
  for (const item of value) {
    const normalized = boundedString(item, maximumLength).trim()
    const key = normalized.normalize('NFKC').toLocaleLowerCase()
    if (normalized && !unique.has(key)) unique.set(key, normalized)
    if (unique.size >= maximumItems) break
  }
  return [...unique.values()]
}

function normalizeReview(value: unknown): NoteReview | undefined {
  const review = recordOf(value)
  if (!review) return undefined
  const field = (name: keyof NoteReview) => boundedString(review[name], NOTE_REVIEW_FIELD_MAX_LENGTH)
  const rating = typeof review.processRating === 'number' && Number.isInteger(review.processRating)
    && review.processRating >= 1 && review.processRating <= 5 ? review.processRating : null
  return {
    status: review.status === 'done' ? 'done' : 'draft',
    setup: field('setup'),
    entryReason: field('entryReason'),
    execution: field('execution'),
    emotion: field('emotion'),
    lesson: field('lesson'),
    nextAction: field('nextAction'),
    processRating: rating,
  }
}

export function normalizeStoredFolder(value: unknown): NoteFolder | null {
  const folder = recordOf(value)
  if (!folder) return null
  const id = boundedString(folder.id, 240).trim()
  if (!id) return null
  const order = safeOrder(folder.order)
  const color = typeof folder.color === 'string' && /^#[\da-f]{6}$/i.test(folder.color)
    ? folder.color
    : FOLDER_COLORS[order % FOLDER_COLORS.length]
  const parentId = boundedString(folder.parentId, 240).trim()
  return {
    id,
    name: (typeof folder.name === 'string' ? folder.name.trim() : '').slice(0, FOLDER_NAME_MAX_LENGTH),
    color,
    order,
    createdAt: safeTimestamp(folder.createdAt),
    ...(parentId && parentId !== id ? { parentId } : {}),
  }
}

export function normalizeStoredNote(value: unknown): Note | null {
  const note = recordOf(value)
  if (!note) return null
  const id = boundedString(note.id, 240).trim()
  if (!id) return null
  const folderId = boundedString(note.folderId, 240).trim() || null
  const kind: NoteKind = note.kind === 'trade-review' || note.kind === 'session-plan' || note.kind === 'weekly-review' ? note.kind : 'note'
  const review = normalizeReview(note.review)
  return {
    id,
    folderId,
    title: boundedString(note.title, NOTE_TITLE_MAX_LENGTH),
    content: boundedString(note.content, NOTE_CONTENT_MAX_LENGTH),
    order: safeOrder(note.order),
    createdAt: safeTimestamp(note.createdAt),
    updatedAt: safeTimestamp(note.updatedAt),
    kind,
    tags: normalizeStringList(note.tags, 30, 64),
    linkedTradeIds: normalizeStringList(note.linkedTradeIds, NOTE_LINKED_TRADE_LIMIT, 240),
    pinned: note.pinned === true,
    ...(review ? { review } : {}),
  }
}

export function newId(): string {
  return crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

export function newFolder(order: number, name = ''): NoteFolder {
  return {
    id: newId(),
    name,
    color: FOLDER_COLORS[order % FOLDER_COLORS.length],
    order,
    createdAt: Date.now(),
  }
}

export function newNote(order: number, folderId: string | null): Note {
  const now = Date.now()
  return {
    id: newId(),
    folderId,
    title: '',
    content: '',
    order,
    createdAt: now,
    updatedAt: now,
  }
}

export async function saveFolder(folder: NoteFolder): Promise<void> {
  if (folder.name.trim().length > FOLDER_NAME_MAX_LENGTH) throw new Error('note-folder-name-too-long')
  const normalized = normalizeStoredFolder(folder)
  if (!normalized) throw new Error('invalid-note-folder')
  await upsertDoc('noteFolders', normalized.id, normalized)
}

export async function patchFolder(id: string, patch: Partial<NoteFolder>): Promise<void> {
  await upsertDoc('noteFolders', id, patch)
}

export async function deleteFolder(id: string): Promise<void> {
  await removeDoc('noteFolders', id)
}

export async function saveNote(note: Note): Promise<void> {
  if (note.title.length > NOTE_TITLE_MAX_LENGTH || note.content.length > NOTE_CONTENT_MAX_LENGTH) {
    throw new Error('note-too-large')
  }
  const normalized = normalizeStoredNote(note)
  if (!normalized) throw new Error('invalid-note')
  await upsertDoc('notes', normalized.id, normalized)
}

export async function patchNote(id: string, patch: Partial<Note>): Promise<void> {
  await upsertDoc('notes', id, patch)
}

export async function deleteNote(id: string): Promise<void> {
  await removeDoc('notes', id)
}

export function notePreview(note: Note): string {
  if (!note.content) return ''
  return note.content
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()
}
