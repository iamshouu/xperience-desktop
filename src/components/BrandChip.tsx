import { Link } from 'react-router-dom'
import { BrandWordmark } from './LogoMark'

export default function BrandChip({ forceDark = false }: { forceDark?: boolean }) {
  return (
    <Link
      to="/app"
      aria-label="Xperience — home"
      className="pointer-events-auto group fixed left-4 top-[max(1rem,env(safe-area-inset-top))] z-50 select-none sm:left-6 sm:top-5"
    >
      <BrandWordmark
        tone={forceDark ? 'light' : 'auto'}
        className={[
          'h-[40px] w-auto transition-transform duration-200 ease-out group-hover:scale-[1.025] sm:h-[46px]',
          forceDark ? '' : '[[data-theme=light]_&]:brightness-[0.16]',
        ].join(' ')}
      />
    </Link>
  )
}
