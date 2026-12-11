import { motion } from 'motion/react'
import { CircleDashed } from 'lucide-react'
import type { ReactNode } from 'react'

export default function WidgetEmpty({
  title,
  hint,
  framed = true,
  info,
}: {
  title: string
  hint?: string
  framed?: boolean
  info?: ReactNode
}) {
  const inner = (
    <>
      <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[rgb(var(--overlay)/0.1)] bg-[rgb(var(--overlay)/0.03)] text-ink-100">
        <CircleDashed size={18} strokeWidth={1.75} />
      </div>
      <p className="text-[13px] font-semibold text-ink-50">{title}</p>
      {hint && <p className="max-w-[230px] text-[11.5px] leading-snug text-ink-100">{hint}</p>}
    </>
  )

  if (!framed) {
    return (
      <div className="relative flex h-full flex-1 flex-col items-center justify-center gap-3 text-center">
        {info && <div className="absolute right-0 top-0">{info}</div>}
        {inner}
      </div>
    )
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className="liquid-glass relative flex h-full flex-col items-center justify-center gap-3 overflow-hidden rounded-2xl p-5 text-center"
    >
      {info && <div className="absolute right-3 top-3">{info}</div>}
      {inner}
    </motion.div>
  )
}
