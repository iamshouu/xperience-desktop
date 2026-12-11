type Row = { id: string } & Record<string, unknown>

interface Workspace {
  list(collection: string): Promise<Row[]>
  upsert(collection: string, id: string, patch: object): Promise<void>
  remove(collection: string, id: string): Promise<void>
  removeWhere(collection: string, field: string, value: string): Promise<void>
  clear(collection: string): Promise<void>
  clearAll(): Promise<void>
  deleteTradingPlan(id: string): Promise<void>
  saveMedia(path: string, mime: string, bytes: Uint8Array): Promise<void>
  importArchive(): Promise<{ documents: number; inserted: number; media: number } | null>
  exportArchive(): Promise<boolean>
}

declare global {
  interface Window { xperienceWorkspace?: Workspace }
}

export function workspace(): Workspace {
  if (!window.xperienceWorkspace) throw new Error('Open Xperience through the Windows application')
  return window.xperienceWorkspace
}
