import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { TDA_TIMEFRAMES } from '../lib/tradingPlans'
import { useT } from '../hooks/useT'

/* Timeframe chip for a chart. Clicking picks one; clicking the active one
 * clears it. Reads as a label until you touch it. */

export default function TfPicker({
  value,
  onChange,
}: {
  value: string | null
  onChange: (tf: string | null) => void
}) {
  const { t } = useT()
  const [open, setOpen] = useState(false)

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={[
          'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 transition-colors',
          open
            ? 'border-[rgb(var(--overlay)/0.22)] bg-[rgb(var(--overlay)/0.05)]'
            : 'border-[rgb(var(--overlay)/0.12)] hover:bg-[rgb(var(--overlay)/0.05)]',
        ].join(' ')}
      >
        <span className="text-[10px] text-ink-100">{t('plans.shots.tf')}</span>
        <span className="font-mono text-[10.5px] font-medium text-ink-100">{value ?? '—'}</span>
        <ChevronDown size={10} className={['text-ink-100 transition-transform', open ? 'rotate-180' : ''].join(' ')} />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute left-0 top-[calc(100%+4px)] z-20 grid w-[186px] grid-cols-3 gap-1 rounded-lg border border-[rgb(var(--overlay)/0.1)] bg-ink-800 p-1.5 shadow-[0_20px_50px_-20px_rgba(0,0,0,0.7)]">
            {TDA_TIMEFRAMES.map((tf) => {
              const active = value === tf
              return (
                <button
                  key={tf}
                  type="button"
                  onClick={() => { onChange(active ? null : tf); setOpen(false) }}
                  className={[
                    'rounded px-2 py-1 font-mono text-[11px] font-medium transition-colors',
                    active ? 'bg-ink-50 text-ink-950' : 'text-ink-100 hover:bg-[rgb(var(--overlay)/0.06)]',
                  ].join(' ')}
                >
                  {tf}
                </button>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
