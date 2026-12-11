import { motion } from 'motion/react'
import { Loader2 } from 'lucide-react'

function Tile({ delay }: { delay: number }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3, delay }}
      aria-hidden
      className="h-[168px] w-[380px] max-w-full rounded-2xl border border-[rgb(var(--overlay)/0.08)] bg-[rgb(var(--overlay)/0.02)]"
    >
      <div className="flex h-full items-center justify-center">
        <div className="h-3 w-28 animate-pulse rounded bg-white/[0.07] [[data-theme=light]_&]:bg-black/[0.06]" />
      </div>
    </motion.div>
  )
}

export function GridLoading({ count, label }: { count: number; label: string }) {
  if (count <= 0) {
    return (
      <div className="flex items-center justify-center gap-2.5 py-20 text-ink-100" aria-live="polite">
        <Loader2 size={15} className="animate-spin" />
        <span className="font-mono text-[12px]">{label}</span>
      </div>
    )
  }
  return (
    <div className="flex flex-wrap gap-5" aria-busy="true" aria-live="polite">
      {Array.from({ length: count }, (_, i) => (
        <Tile key={i} delay={i * 0.04} />
      ))}
    </div>
  )
}
