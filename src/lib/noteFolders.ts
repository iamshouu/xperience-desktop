import type { NoteFolder } from './notes'

/** Legacy, missing-parent and cyclic folders remain reachable at the root. */
export function folderParent(folder: NoteFolder, folders: NoteFolder[]): string | null {
  const seen = new Set([folder.id])
  let parent = folder.parentId
  while (parent) {
    if (seen.has(parent)) return null
    seen.add(parent)
    const item = folders.find(candidate => candidate.id === parent)
    if (!item) return null
    parent = item.parentId
  }
  return folder.parentId || null
}

export function folderDescendants(id: string, folders: NoteFolder[]): Set<string> {
  const result = new Set([id])
  let changed = true
  while (changed) {
    changed = false
    for (const folder of folders) {
      if (folder.parentId && result.has(folder.parentId) && !result.has(folder.id)) { result.add(folder.id); changed = true }
    }
  }
  return result
}

export function folderOptions(folders: NoteFolder[], exclude?: string): { value: string; label: string }[] {
  const excluded = exclude ? folderDescendants(exclude, folders) : new Set<string>()
  const walk = (parent: string | null, path: string[]): { value: string; label: string }[] => folders
    .filter(folder => folderParent(folder, folders) === parent && !excluded.has(folder.id))
    .flatMap(folder => [{ value: folder.id, label: [...path, folder.name].join(' / ') }, ...walk(folder.id, [...path, folder.name])])
  return walk(null, [])
}

export function assertFolderParent(id: string, parentId: string | null | undefined, folders: NoteFolder[]) {
  if (parentId && (!folders.some(folder => folder.id === parentId) || folderDescendants(id, folders).has(parentId))) throw new Error('invalid-folder-parent')
}

/** Deleting a container preserves its notes and promotes its immediate children. */
export function folderRemovalPlan(id: string, folders: NoteFolder[]) {
  const folder = folders.find(item => item.id === id)
  return { parentId: folder ? folderParent(folder, folders) : null, children: folders.filter(item => item.parentId === id && item.id !== id).map(item => item.id) }
}
