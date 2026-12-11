type Document = { id: string }

type LocalDocument<T> = { value: T | null; revision: number; dirty: boolean }

export interface NoteCollectionSnapshot<T> {
  items: T[]
  loaded: boolean
  error: string | null
}

/** Account-scoped notebook state. Writes to one document always finish in order. */
export class NoteWriteQueue<T extends Document> {
  private remote = new Map<string, T>()
  private accepted = new Map<string, T>()
  private local = new Map<string, LocalDocument<T>>()
  private tails = new Map<string, Promise<void>>()
  private pending = new Map<string, number>()
  private deleted = new Set<string>()
  private listeners = new Set<() => void>()
  private revision = 0
  private snapshot: NoteCollectionSnapshot<T> = { items: [], loaded: false, error: null }
  private assertAccount: () => void
  private write: (item: T) => Promise<void>
  private erase: (id: string) => Promise<void>
  private acknowledged: (remote: T, local: T) => boolean
  private projectPending?: (confirmed: T | undefined, pending: T) => T

  constructor(options: {
    assertAccount: () => void
    write: (item: T) => Promise<void>
    erase: (id: string) => Promise<void>
    acknowledged: (remote: T, local: T) => boolean
    /** Keep confirmation-sensitive fields unchanged until a write succeeds. */
    projectPending?: (confirmed: T | undefined, pending: T) => T
  }) {
    this.assertAccount = options.assertAccount
    this.write = options.write
    this.erase = options.erase
    this.acknowledged = options.acknowledged
    this.projectPending = options.projectPending
  }

  getSnapshot = (): NoteCollectionSnapshot<T> => this.snapshot

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  private publish(error = this.snapshot.error): void {
    const records = new Map(this.remote)
    for (const [id, local] of this.local) {
      if (local.value) {
        const accepted = this.accepted.get(id)
        const remote = this.remote.get(id)
        const confirmed = !accepted || (remote && this.acknowledged(remote, accepted)) ? remote : accepted
        records.set(id, this.projectPending && (local.dirty || this.pending.get(id))
          ? this.projectPending(confirmed, local.value)
          : local.value)
      }
      else records.delete(id)
    }
    for (const id of this.deleted) records.delete(id)
    this.snapshot = { ...this.snapshot, items: [...records.values()], error }
    this.listeners.forEach((listener) => listener())
  }

  private reconcile(): void {
    for (const [id, local] of this.local) {
      const remote = this.remote.get(id)
      if (!this.pending.get(id) && !local.dirty && local.value && remote
        && this.acknowledged(remote, local.value)) this.local.delete(id)
    }
  }

  receive(items: T[]): void {
    this.remote = new Map(items.map((item) => {
      const previous = this.remote.get(item.id)
      // Different mounted subscribers can finish reads in a different order.
      return [item.id, previous && this.acknowledged(previous, item) ? previous : item]
    }))
    this.snapshot = { ...this.snapshot, loaded: true }
    this.reconcile()
    this.publish()
  }

  loadFailed(): void {
    this.snapshot = { ...this.snapshot, loaded: true }
    this.publish('Не удалось загрузить заметки. Проверьте соединение и повторите попытку.')
  }

  private hasDirty(): boolean { return [...this.local.values()].some((item) => item.dirty) }

  clearError(): void { this.publish(this.hasDirty() ? this.snapshot.error : null) }

  private enqueue(id: string, task: () => Promise<void>): Promise<void> {
    const previous = this.tails.get(id) ?? Promise.resolve()
    const result = previous.then(() => {
      // A queued save must never use the next account's authenticated session.
      this.assertAccount()
      return task()
    })
    const settled = result.then(() => undefined, () => undefined)
    this.tails.set(id, settled)
    void settled.then(() => {
      if (this.tails.get(id) === settled) this.tails.delete(id)
    })
    return result
  }

  async create(item: T): Promise<void> {
    this.assertAccount()
    if (this.deleted.has(item.id)) throw new Error('Эта заметка уже удалена.')
    try {
      // Publish only after the server accepts the document: no phantom rows.
      await this.enqueue(item.id, () => this.write(item))
      this.accepted.set(item.id, item)
      this.local.set(item.id, { value: item, revision: ++this.revision, dirty: false })
      this.reconcile()
      this.clearError()
    } catch (error) {
      this.publish('Не удалось создать заметку или папку. Повторите попытку.')
      throw error
    }
  }

  async update(id: string, patch: Partial<T>): Promise<void> {
    this.assertAccount()
    // Editor cleanup may still flush its debounce after the delete click.
    if (this.deleted.has(id)) return
    // Presentation may deliberately withhold an unconfirmed status. Rebase on
    // the complete draft so a subsequent text edit preserves the pending intent.
    const current = this.local.get(id)?.value ?? this.snapshot.items.find((item) => item.id === id)
    if (!current) throw new Error('Заметка или папка больше не существует.')
    const value = { ...current, ...patch, id }
    const revision = ++this.revision
    this.local.set(id, { value, revision, dirty: true })
    this.pending.set(id, (this.pending.get(id) ?? 0) + 1)
    this.publish()
    try {
      // The full local document includes earlier edits even if a request failed.
      await this.enqueue(id, () => this.write(value))
      this.accepted.set(id, value)
      const latest = this.local.get(id)
      if (latest?.revision === revision) latest.dirty = false
      if (!this.hasDirty()) this.snapshot = { ...this.snapshot, error: null }
    } catch (error) {
      this.publish('Изменения не отправлены. Они сохранены в этой сессии — повторите сохранение.')
      throw error
    } finally {
      this.pending.set(id, Math.max(0, (this.pending.get(id) ?? 1) - 1))
      this.reconcile()
      this.publish()
    }
  }

  async remove(id: string): Promise<void> {
    this.assertAccount()
    if (this.deleted.has(id)) return
    const current = this.snapshot.items.find((item) => item.id === id)
    this.deleted.add(id)
    this.local.set(id, { value: null, revision: ++this.revision, dirty: false })
    this.publish()
    try {
      // Wait for every previously queued save before deleting the server row.
      await this.enqueue(id, () => this.erase(id))
      this.remote.delete(id)
      this.accepted.delete(id)
      this.clearError()
    } catch (error) {
      this.deleted.delete(id)
      if (current) this.local.set(id, { value: current, revision: ++this.revision, dirty: true })
      else this.local.delete(id)
      this.publish('Не удалось удалить заметку или папку. Повторите попытку.')
      throw error
    }
  }

  async retry(): Promise<void> {
    const dirty = [...this.local.entries()].filter(([id, item]) => item.dirty && item.value && !this.pending.get(id))
    const results = await Promise.allSettled(dirty.map(([id]) => this.update(id, {})))
    const failure = results.find((result) => result.status === 'rejected')
    if (failure?.status === 'rejected') throw failure.reason
  }
}
