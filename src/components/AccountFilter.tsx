import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, Wallet } from 'lucide-react'
import type { Account } from '../lib/accounts'

export default function AccountFilter({
  accounts,
  value,
  onChange,
  allLabel,
}: {
  accounts: Account[]
  value: string | null
  onChange: (id: string | null) => void
  allLabel: string
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('mousedown', onDown)
    return () => window.removeEventListener('mousedown', onDown)
  }, [open])

  const currentName = value ? accounts.find((a) => a.id === value)?.name ?? allLabel : allLabel
  const opt = (id: string | null, label: string) => (
    <button
      key={id ?? 'all'}
      type="button"
      onClick={() => {
        onChange(id)
        setOpen(false)
      }}
      className="flex w-full items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-left text-[12.5px] text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.05)]"
    >
      <span className="truncate">{label}</span>
      {value === id && <Check size={13} className="shrink-0 text-accent" />}
    </button>
  )

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="xp-control flex h-[34px] items-center gap-2 rounded-full border border-[rgb(var(--overlay)/0.08)] bg-[rgb(var(--overlay)/0.02)] px-3 text-[12.5px] text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.05)]"
        aria-label={allLabel}
      >
        <Wallet size={13} className="shrink-0 text-ink-100" />
        <span className="max-w-[120px] truncate">{currentName}</span>
        <ChevronDown size={13} className="shrink-0 text-ink-100" />
      </button>
      {open && (
        <div className="absolute right-0 top-[calc(100%+6px)] z-50 w-[210px] rounded-lg border border-[rgb(var(--overlay)/0.10)] bg-[var(--color-popover)] p-1 shadow-[0_20px_50px_-20px_rgba(0,0,0,0.6)]">
          {opt(null, allLabel)}
          {accounts.map((a) => opt(a.id, a.name))}
        </div>
      )}
    </div>
  )
}
