import type { ReactNode } from 'react'

interface Props {
  title: string
  description?: string
  actions?: ReactNode
  className?: string
}

export default function SectionHeader({ title, description, actions, className = '' }: Props) {
  return (
    <header
      className={[
        'mb-7 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between',
        className,
      ].filter(Boolean).join(' ')}
    >
      <div className="min-w-0 max-w-3xl">
        <h1 className="text-[32px] font-semibold leading-[0.96] tracking-[-0.04em] text-ink-50 sm:text-[38px] lg:text-[42px]">
          {title}
        </h1>
        {description && (
          <p className="mt-3 max-w-2xl text-[14px] leading-relaxed text-ink-100 sm:text-[15px]">{description}</p>
        )}
      </div>
      {actions && <div className="xp-section-actions flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}
