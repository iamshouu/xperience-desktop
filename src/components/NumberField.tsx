import { useRef } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'

/* Number input with our own stepper. The native spinner is a browser-styled
 * blob that sits on top of whatever the field already shows, so it is hidden and
 * replaced: the suffix and the arrows are laid out in a row, which is why they
 * cannot collide. */

interface Props {
  value: string
  onChange: (v: string) => void
  step?: number
  min?: number
  max?: number
  /* Unit shown inside the field, e.g. "%". */
  suffix?: string
  placeholder?: string
  ariaLabel?: string
}

/* Steps of 0.5 must not produce 2.9000000000000004. */
function decimalsOf(step: number): number {
  return String(step).split('.')[1]?.length ?? 0
}

export default function NumberField({ value, onChange, step = 1, min, max, suffix, placeholder, ariaLabel }: Props) {
  /* Two clicks inside one task would both read the same stale prop and lose a
   * step, so the stepper reads what it last produced. */
  const latest = useRef(value)
  latest.current = value

  const bump = (dir: 1 | -1) => {
    const current = parseFloat(latest.current.replace(',', '.'))
    const base = Number.isFinite(current) ? current : 0
    let next = base + dir * step
    if (min != null) next = Math.max(min, next)
    if (max != null) next = Math.min(max, next)
    const out = String(Number(next.toFixed(decimalsOf(step))))
    latest.current = out
    onChange(out)
  }

  return (
    <div className="flex h-[38px] w-full items-center rounded-lg border border-[rgb(var(--overlay)/0.08)] bg-[rgb(var(--overlay)/0.03)] pl-3 pr-1 transition-colors focus-within:border-[rgb(var(--overlay)/0.18)]">
      <input
        aria-label={ariaLabel}
        type="number"
        inputMode="decimal"
        step={step}
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="min-w-0 flex-1 bg-transparent font-mono text-[13px] tabular-nums text-ink-50 outline-none placeholder:font-sans placeholder:text-ink-500 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />

      {suffix && <span className="pointer-events-none pl-1.5 font-mono text-[12px] text-ink-100">{suffix}</span>}

      <div className="ml-1.5 flex shrink-0 flex-col">
        {([1, -1] as const).map((dir) => (
          <button
            key={dir}
            type="button"
            tabIndex={-1}
            onClick={() => bump(dir)}
            aria-label={dir === 1 ? 'Increase' : 'Decrease'}
            className={[
              'flex h-[15px] w-[18px] items-center justify-center text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.07)] hover:text-ink-50',
              dir === 1 ? 'rounded-t-[4px]' : 'rounded-b-[4px]',
            ].join(' ')}
          >
            {dir === 1 ? <ChevronUp size={11} strokeWidth={2.5} /> : <ChevronDown size={11} strokeWidth={2.5} />}
          </button>
        ))}
      </div>
    </div>
  )
}
