import { motion } from 'motion/react'
import type { HTMLAttributes, ReactNode } from 'react'

interface Props extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode
  delay?: number
  variant?: 'flat' | 'elevated' | 'sunken'
  noAnimate?: boolean
  noHover?: boolean
}

export default function Card({
  children,
  delay = 0,
  variant = 'flat',
  noAnimate = false,
  noHover = false,
  className = '',
  ...rest
}: Props) {
  const surface =
    variant === 'elevated'
      ? 'bg-ink-700 border-ink-500'
      : variant === 'sunken'
      ? 'bg-black border-ink-600'
      : 'liquid-glass border-ink-600'

  const initial = noAnimate ? false : { opacity: 0, y: 8 }
  const animate = noAnimate ? undefined : { opacity: 1, y: 0 }

  return (
    <motion.div
      initial={initial}
      animate={animate}
      transition={{ duration: 0.4, delay, ease: [0.22, 1, 0.36, 1] }}
      whileHover={noHover ? undefined : { borderColor: 'var(--color-ink-500)' }}
      className={[
        'rounded-xl border transition-colors duration-200',
        surface,
        className,
      ].join(' ')}
      {...(rest as React.ComponentProps<typeof motion.div>)}
    >
      {children}
    </motion.div>
  )
}
