import type { PlanNarrative } from '../lib/tradingPlans'
import { useT } from '../hooks/useT'

/* The bias a plan carries. Static and rectangular — the swatch is a marker, not
 * a live indicator. Tones lean on the theme-aware up/down tokens so the tag
 * stays legible on the light surface too. */

const TONE: Record<PlanNarrative, { box: string; swatch: string }> = {
  bullish: { box: 'border-up/30 bg-up/[0.08] text-up', swatch: 'bg-up' },
  bearish: { box: 'border-down/30 bg-down/[0.08] text-down', swatch: 'bg-down' },
  neutral: { box: 'border-[rgb(var(--overlay)/0.14)] bg-[rgb(var(--overlay)/0.04)] text-ink-100', swatch: 'bg-ink-300' },
}

export default function NarrativeTag({
  narrative,
  size = 'sm',
}: {
  narrative: PlanNarrative
  size?: 'sm' | 'md'
}) {
  const { t } = useT()
  const tone = TONE[narrative]
  const md = size === 'md'
  return (
    <span
      className={[
        'inline-flex items-center gap-1.5 rounded-md border font-medium uppercase tracking-[0.14em]',
        md ? 'px-2.5 py-1 text-[10.5px]' : 'px-2 py-0.5 text-[9.5px]',
        tone.box,
      ].join(' ')}
    >
      <span aria-hidden className={['h-[7px] w-[7px] rounded-[2px]', tone.swatch].join(' ')} />
      {t(`plans.narrative.${narrative}`)}
    </span>
  )
}
