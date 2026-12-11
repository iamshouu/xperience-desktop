import type { ReactNode } from 'react'

export default function SectionEyebrow({
  children,
  className = '',
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div className={className}>
      <span className="inline-flex items-center rounded-md border border-white/[0.14] px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.2em] text-ink-100">
        {children}
      </span>
    </div>
  )
}

export function PanelMark({ className = '' }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={['h-[7px] w-[7px] shrink-0 rounded-[2px] border border-white/30', className]
        .filter(Boolean)
        .join(' ')}
    />
  )
}
