import { useEffect, useState } from 'react'
import { useTheme } from '../hooks/useTheme'

export default function TopScrim() {
  const { theme } = useTheme()
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const base = theme === 'light' ? '230, 232, 238' : '13, 13, 13'

  return (
    <div
      aria-hidden
      className={[
        'pointer-events-none fixed inset-x-0 top-0 z-40 h-24 transition-opacity duration-300',
        scrolled ? 'opacity-100' : 'opacity-0',
      ].join(' ')}
      style={{
        background: `linear-gradient(to bottom, rgba(${base}, 1) 0%, rgba(${base}, 0.85) 45%, rgba(${base}, 0) 100%)`,
        backdropFilter: 'blur(10px)',
        WebkitBackdropFilter: 'blur(10px)',
        maskImage: 'linear-gradient(to bottom, #000 0%, #000 60%, transparent 100%)',
        WebkitMaskImage: 'linear-gradient(to bottom, #000 0%, #000 60%, transparent 100%)',
      }}
    />
  )
}
