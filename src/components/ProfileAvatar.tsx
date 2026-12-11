import { useState, type CSSProperties, type ImgHTMLAttributes } from 'react'
import { type ImageFetchPriority } from '../lib/profileAvatarPreload'
import { cn } from '../lib/utils'
import LogoMark from './LogoMark'
import StorageImage from './StorageImage'

type ProfileAvatarProps = {
  photo?: string | null
  name?: string
  className?: string
  imageClassName?: string
  markClassName?: string
  style?: CSSProperties
  decorative?: boolean
  pending?: boolean
  loading?: ImgHTMLAttributes<HTMLImageElement>['loading']
  fetchPriority?: ImageFetchPriority
}

/**
 * Canonical profile avatar renderer. A saved profile photo is the only custom
 * source; when it is absent every surface falls back to the Xperience mark.
 * Legacy avatar colours stay readable in persisted profiles but never affect
 * rendering here.
 */
export default function ProfileAvatar({
  photo,
  name,
  className,
  imageClassName,
  markClassName,
  style,
  decorative = false,
  pending = false,
  loading,
  fetchPriority = 'auto',
}: ProfileAvatarProps) {
  const accessibleName = name?.trim() || 'Xperience avatar'
  const [readyPhoto, setReadyPhoto] = useState<string | null>(null)
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null)
  const photoReady = Boolean(photo && readyPhoto === photo)
  const photoFailed = Boolean(photo && failedPhoto === photo)
  const showBrandFallback = (!photo && !pending) || photoFailed

  return (
    <span
      className={cn('relative inline-flex shrink-0 items-center justify-center overflow-hidden', className)}
      style={style}
      role={showBrandFallback && !decorative ? 'img' : undefined}
      aria-label={showBrandFallback && !decorative ? accessibleName : undefined}
      aria-hidden={showBrandFallback && decorative ? true : undefined}
    >
      <span
        className={cn(
          'profile-avatar__fallback absolute inset-0 flex items-center justify-center transition-opacity duration-200',
          photo && photoReady ? 'opacity-0' : 'opacity-100',
        )}
        aria-hidden="true"
      >
        <LogoMark
          decorative
          className={cn(
            'relative z-[1] h-[52%] w-[52%] object-contain transition-opacity duration-150',
            showBrandFallback ? 'opacity-100' : '!opacity-0',
            markClassName,
          )}
        />
      </span>
      {photo ? (
        <StorageImage
          src={photo}
          alt={decorative ? '' : accessibleName}
          className={cn(
            'relative z-[1] h-full w-full object-cover transition-opacity duration-200',
            photoReady ? 'opacity-100' : 'opacity-0',
            imageClassName,
          )}
          draggable={false}
          decoding="async"
          loading={loading}
          fetchPriority={fetchPriority}
          referrerPolicy="no-referrer"
          onLoad={() => { setReadyPhoto(photo ?? null); setFailedPhoto(null) }}
          onError={() => setFailedPhoto(photo ?? null)}
        />
      ) : null}
    </span>
  )
}
