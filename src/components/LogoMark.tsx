import type { ImgHTMLAttributes } from 'react'

export type BrandLogoVariant = 'mark' | 'wordmark' | 'wordmark-black' | 'watermark'

type BrandLogoProps = Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> & {
  variant?: BrandLogoVariant
  decorative?: boolean
  tone?: 'auto' | 'light' | 'dark'
}

const BRAND_SOURCES: Record<BrandLogoVariant, string> = {
  mark: '/brand/xperience-mark-black.png',
  wordmark: '/brand/xperience-wordmark-white.png',
  'wordmark-black': '/brand/xperience-wordmark-black.png',
  watermark: '/brand/xperience-mark-black.png',
}

export function BrandLogo({
  variant = 'mark',
  decorative = false,
  tone = 'auto',
  alt = 'Xperience',
  draggable,
  decoding,
  ...props
}: BrandLogoProps) {
  const className = [
    'brand-logo',
    `brand-logo--${variant}`,
    props.className,
  ].filter(Boolean).join(' ')

  return (
    <img
      {...props}
      className={className}
      data-brand-tone={tone}
      src={BRAND_SOURCES[variant]}
      alt={decorative ? '' : alt}
      aria-hidden={decorative || undefined}
      draggable={draggable ?? false}
      decoding={decoding ?? 'async'}
    />
  )
}

export function BrandWordmark(props: Omit<BrandLogoProps, 'variant'>) {
  return <BrandLogo {...props} variant="wordmark" />
}

export function BrandWordmarkBlack(props: Omit<BrandLogoProps, 'variant'>) {
  return <BrandLogo {...props} variant="wordmark-black" />
}

export function BrandWatermark(props: Omit<BrandLogoProps, 'variant'>) {
  return <BrandLogo {...props} variant="watermark" />
}

export default function LogoMark(props: Omit<BrandLogoProps, 'variant'>) {
  return <BrandLogo {...props} variant="mark" />
}
