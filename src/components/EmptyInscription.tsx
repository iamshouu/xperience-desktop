import { motion } from 'motion/react'
import type { ReactNode } from 'react'

/* Пустое состояние раздела — не окно с рамкой, а спокойная надпись на фоне:
 * тонкий акцент-штрих, крупный заголовок и подпись по центру. Добавление —
 * постоянной кнопкой в шапке раздела; `action` оставлен опционально на случай,
 * если у раздела кнопки в шапке нет. `mono` сохраняет терминальную типографику
 * (бэктесты / система). Цвета — theme-aware ink-токены, светлая тема безопасна. */
export default function EmptyInscription({
  title,
  desc,
  mono = false,
  action,
}: {
  title: string
  desc?: string
  mono?: boolean
  action?: ReactNode
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
      className="flex flex-col items-center justify-center px-6 py-24 text-center sm:py-28"
    >
      <span
        aria-hidden
        className="mb-6 h-px w-10 bg-gradient-to-r from-transparent via-accent/50 to-transparent"
      />
      <h3
        className={
          mono
            ? 'font-mono text-[21px] font-medium tracking-tight text-ink-50'
            : 'text-[27px] font-semibold tracking-tight text-ink-50 sm:text-[31px]'
        }
      >
        {title}
      </h3>
      {desc && (
        <p
          className={
            mono
              ? 'mx-auto mt-3 max-w-md font-mono text-[12.5px] leading-relaxed text-ink-300'
              : 'mx-auto mt-3 max-w-sm text-[14px] leading-relaxed text-ink-300'
          }
        >
          {desc}
        </p>
      )}
      {action && <div className="mt-7">{action}</div>}
    </motion.div>
  )
}
