import { assertFolderParent, folderRemovalPlan } from '../lib/noteFolders'
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { getCurrentUser } from "../desktop/identity"
import { subscribeCollection } from "../desktop/documents"
import {
  deleteFolder as deleteFolderDoc,
  deleteNote as deleteNoteDoc,
  saveFolder,
  saveNote,
  normalizeStoredFolder,
  normalizeStoredNote,
  type Note,
  type NoteFolder,
} from '../lib/notes'
import { NoteWriteQueue } from '../lib/noteWriteQueue'
import { deleteCardImages, imageUrlsIn } from "../desktop/media"
import { useAuth } from './useAuth'
import { assertJournalWritable, getDemoCollection, isReadonlyDemo } from '../lib/demoSession'

function makeNotebook(uid: string | null) {
  const assertAccount = () => {
    assertJournalWritable()
    if (!uid || getCurrentUser()?.uid !== uid) throw new Error('Войдите в аккаунт, чтобы сохранить заметки.')
  }
  return {
    notes: new NoteWriteQueue<Note>({
      assertAccount,
      write: saveNote,
      erase: deleteNoteDoc,
      acknowledged: (remote, local) => remote.updatedAt >= local.updatedAt,
      projectPending: (confirmed, pending) => pending.review
        ? { ...pending, review: { ...pending.review, status: confirmed?.review?.status ?? 'draft' } }
        : pending,
    }),
    folders: new NoteWriteQueue<NoteFolder>({
      assertAccount,
      write: saveFolder,
      erase: deleteFolderDoc,
      acknowledged: (remote, local) => remote.name === local.name && remote.color === local.color
        && remote.order === local.order && remote.createdAt === local.createdAt && (remote.parentId ?? null) === (local.parentId ?? null),
    }),
  }
}

// Pending saves and failed local edits survive leaving the Notes section, but
// each account gets its own state. Never hydrate from the unscoped cloud cache.
const notebooks = new Map<string | null, ReturnType<typeof makeNotebook>>()
function notebookFor(uid: string | null) {
  let notebook = notebooks.get(uid)
  if (!notebook) { notebook = makeNotebook(uid); notebooks.set(uid, notebook) }
  return notebook
}

export interface NotebookApi {
  folders: NoteFolder[]
  notes: Note[]
  loaded: boolean
  error: string | null
  retryLoad: () => void
  retrySave: () => Promise<void>
  createFolder: (folder: NoteFolder) => Promise<void>
  updateFolder: (id: string, patch: Partial<NoteFolder>) => Promise<void>
  removeFolder: (id: string) => Promise<void>
  createNote: (note: Note) => Promise<void>
  updateNote: (id: string, patch: Partial<Note>) => Promise<void>
  removeNote: (id: string) => Promise<void>
}

export function useNotebook(): NotebookApi {
  const { user, loading: authLoading } = useAuth()
  const uid = isReadonlyDemo() ? '__readonly_demo__' : user?.uid ?? null
  const notebook = useMemo(() => notebookFor(uid), [uid])
  const foldersState = useSyncExternalStore(notebook.folders.subscribe, notebook.folders.getSnapshot)
  const notesState = useSyncExternalStore(notebook.notes.subscribe, notebook.notes.getSnapshot)
  const [loadAttempt, setLoadAttempt] = useState(0)

  useEffect(() => {
    if (isReadonlyDemo()) {
      notebook.folders.receive(getDemoCollection<NoteFolder>('noteFolders'))
      notebook.notes.receive(getDemoCollection<Note>('notes'))
      return
    }
    if (authLoading || !uid) return
    let active = true
    const isCurrent = () => active && getCurrentUser()?.uid === uid
    const unsubF = subscribeCollection<NoteFolder>('noteFolders', (items, meta) => {
      if (isCurrent() && meta.source === 'remote') notebook.folders.receive(items.map(normalizeStoredFolder).filter((item): item is NoteFolder => item !== null))
    }, () => { if (isCurrent()) notebook.folders.loadFailed() })
    const unsubN = subscribeCollection<Note>('notes', (items, meta) => {
      if (isCurrent() && meta.source === 'remote') notebook.notes.receive(items.map(normalizeStoredNote).filter((item): item is Note => item !== null))
    }, () => { if (isCurrent()) notebook.notes.loadFailed() }, { resolveImages: false })
    return () => { active = false; unsubF(); unsubN() }
  }, [uid, authLoading, notebook, loadAttempt])

  const createFolder = useCallback(async (folder: NoteFolder) => {
    assertFolderParent(folder.id, folder.parentId, notebook.folders.getSnapshot().items)
    await notebook.folders.create(folder)
  }, [notebook])
  const updateFolder = useCallback(async (id: string, patch: Partial<NoteFolder>) => {
    if ('parentId' in patch) assertFolderParent(id, patch.parentId, notebook.folders.getSnapshot().items)
    await notebook.folders.update(id, patch)
  }, [notebook])
  const createNote = useCallback((note: Note) => notebook.notes.create(note), [notebook])
  const updateNote = useCallback((id: string, patch: Partial<Note>) => {
    const previous = notebook.notes.getSnapshot().items.find((note) => note.id === id)
    return notebook.notes.update(id, { ...patch, updatedAt: Math.max(Date.now(), (previous?.updatedAt ?? 0) + 1) })
  }, [notebook])

  const removeFolder = useCallback(async (id: string) => {
    // A previous failed move is still visible optimistically. Confirm it before
    // recomputing the contents, otherwise a retry could skip that child/note.
    await Promise.all([notebook.notes.retry(), notebook.folders.retry()])
    // Move contents first; never delete notes or recursively erase subfolders.
    const { parentId, children } = folderRemovalPlan(id, notebook.folders.getSnapshot().items)
    const orphans = notebook.notes.getSnapshot().items.filter(note => note.folderId === id)
    const moves = await Promise.allSettled([
      ...orphans.map(note => updateNote(note.id, { folderId: parentId })),
      ...children.map(child => notebook.folders.update(child, { parentId })),
    ])
    const failedMove = moves.find(result => result.status === 'rejected')
    if (failedMove?.status === 'rejected') throw failedMove.reason
    await notebook.folders.remove(id)
  }, [notebook, updateNote])

  const removeNote = useCallback(async (id: string) => {
    const target = notebook.notes.getSnapshot().items.find((note) => note.id === id)
    await notebook.notes.remove(id)
    if (target?.content && getCurrentUser()?.uid === uid) {
      // Clean up only after the server confirms deletion; preserve shared images.
      const keep = new Set(notebook.notes.getSnapshot().items.flatMap((note) => imageUrlsIn(note.content)))
      await deleteCardImages(target.content, null, keep).catch((error: unknown) => {
        console.warn('[notes] image cleanup failed', error)
      })
    }
  }, [notebook, uid])

  const retryLoad = useCallback(() => {
    notebook.folders.clearError()
    notebook.notes.clearError()
    setLoadAttempt((attempt) => attempt + 1)
  }, [notebook])

  const retrySave = useCallback(async () => {
    await Promise.all([notebook.notes.retry(), notebook.folders.retry()])
  }, [notebook])

  return {
    folders: useMemo(() => [...foldersState.items].sort((a, b) => a.order - b.order || a.createdAt - b.createdAt), [foldersState.items]),
    notes: useMemo(() => [...notesState.items].sort((a, b) => b.updatedAt - a.updatedAt || b.createdAt - a.createdAt), [notesState.items]),
    loaded: !authLoading && (!uid || (foldersState.loaded && notesState.loaded)),
    error: notesState.error ?? foldersState.error,
    retryLoad,
    retrySave,
    createFolder,
    updateFolder,
    removeFolder,
    createNote,
    updateNote,
    removeNote,
  }
}
