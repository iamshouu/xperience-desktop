import type { ReactNode } from 'react'
import { Plus } from 'lucide-react'

/* The house card: monochrome dossier surface, no colored accent. `flush` drops
 * the padding so covers can run edge-to-edge (the caller pads its own body). */
export function CardShell({
  onClick,
  minH,
  flush = false,
  children,
}: {
  onClick?: () => void
  minH?: number
  flush?: boolean
  children: ReactNode
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onClick?.()
        }
      }}
      style={minH ? { minHeight: minH } : undefined}
      className={[
        'group/tile relative flex w-full cursor-pointer flex-col overflow-hidden rounded-2xl border border-[rgb(var(--overlay)/0.08)] bg-[rgb(var(--overlay)/0.02)] text-left transition-colors duration-200 hover:border-[rgb(var(--overlay)/0.16)] hover:bg-[rgb(var(--overlay)/0.04)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--overlay)/0.25)]',
        flush ? 'p-0' : 'p-5',
      ].join(' ')}
    >
      {children}
    </div>
  )
}

/* Dashed "new item" tile matching the card geometry — shared by the grids. */
export function AddTile({ label, onClick, minH }: { label: string; onClick: () => void; minH: number }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{ minHeight: minH }}
      className="group/add flex w-full flex-col items-center justify-center gap-2.5 rounded-2xl border border-dashed border-[rgb(var(--overlay)/0.14)] text-ink-100 transition-colors hover:border-[rgb(var(--overlay)/0.3)] hover:bg-[rgb(var(--overlay)/0.02)] hover:text-ink-100"
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-[rgb(var(--overlay)/0.14)] transition-colors group-hover/add:border-[rgb(var(--overlay)/0.3)]">
        <Plus size={16} />
      </span>
      <span className="text-[12.5px] font-medium">{label}</span>
    </button>
  )
}
