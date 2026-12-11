// A routing/data scope, not a second journal UI. BrowserRouter's basename keeps
// all existing links and navigation inside the sample journal.
export const DEMO_BASENAME = '/demo'

export function isReadonlyDemo(): boolean {
  return typeof window !== 'undefined' && /^\/demo(?:\/|$)/.test(window.location.pathname)
}

export class ReadonlyDemoError extends Error {
  constructor() { super('readonly_demo'); this.name = 'ReadonlyDemoError' }
}

export function assertJournalWritable(): void {
  if (isReadonlyDemo()) throw new ReadonlyDemoError()
}

function freezeTree<T>(value: T): T {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freezeTree)
    Object.freeze(value)
  }
  return value
}

let collections: Record<string, unknown[]> = {}
export function initializeDemoCollections(source: Record<string, unknown[]>): void {
  if (!isReadonlyDemo()) throw new Error('demo_scope_required')
  collections = freezeTree(structuredClone(source))
}

export function getDemoCollection<T>(name: string): T[] {
  return (collections[name] ?? []) as T[]
}

export function demoReturnPath(value: string | null): string {
  return value && ['/app', '/app/welcome', '/app/accounts', '/app/dashboard', '/app/trades'].includes(value) ? value : '/app'
}

export function leaveReadonlyDemo(): void {
  const returnTo = demoReturnPath(new URLSearchParams(window.location.search).get('returnTo'))
  window.location.assign(returnTo)
}
