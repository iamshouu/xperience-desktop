import { useCallback, useEffect, useRef, useState, type ImgHTMLAttributes, type Ref, type SyntheticEvent } from 'react'
import { cachedImageSource, isCanonicalStorageReference, isStorageReference, resolveImageSource, resolveStorageUrls, storageImageIdentity, type ResolveStorageUrlsOptions } from "../desktop/media"

export type ImageLoadPhase = 'loading' | 'ready' | 'error'
type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'onError'> & {
  src?: string | null
  ref?: Ref<HTMLImageElement>
  onError?: (event: SyntheticEvent<HTMLImageElement, Event>) => void
  onStatusChange?: (phase: ImageLoadPhase) => void
  resolveOptions?: Omit<ResolveStorageUrlsOptions, 'forceRefresh'>
  retryKey?: number
}

function initialSource(reference: string | null | undefined): string | undefined {
  if (!reference) return undefined
  return cachedImageSource(reference) ?? (isCanonicalStorageReference(reference) ? undefined : reference)
}
function usableSource(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && !isCanonicalStorageReference(value)
}

/** Keep the displayed image while signed URLs and cloud representations change. */
export default function StorageImage(props: Props) {
  return <StorageImageFrame key={storageImageIdentity(props.src)} {...props} />
}

function StorageImageFrame({ src, onError, onLoad, onStatusChange, resolveOptions, retryKey = 0, ...props }: Props) {
  const signedUrlTtlSeconds = resolveOptions?.signedUrlTtlSeconds
  const cacheTtlMs = resolveOptions?.cacheTtlMs
  const [source, setSource] = useState(() => initialSource(src))
  const [phase, setPhase] = useState<ImageLoadPhase>('loading')
  const [attempt, setAttempt] = useState(0)
  const alive = useRef(true)
  const requestId = useRef(0)
  const repaired = useRef(false)
  const repairing = useRef(false)
  const failed = useRef(false)
  const lastRetry = useRef(retryKey)

  useEffect(() => {
    alive.current = true
    return () => { alive.current = false; requestId.current += 1 }
  }, [])
  useEffect(() => { onStatusChange?.(phase) }, [phase, onStatusChange])

  useEffect(() => {
    // A new URL for a failed image may restore access; a healthy image keeps
    // its decoded pixels instead of being blanked and downloaded again.
    if (!src) return
    const recoverySource = failed.current ? initialSource(src) : undefined
    if (source && (!recoverySource || recoverySource === source)) return
    let active = true
    const id = ++requestId.current
    const promise = recoverySource ? Promise.resolve(recoverySource)
      : signedUrlTtlSeconds == null && cacheTtlMs == null ? resolveImageSource(src)
        : resolveStorageUrls(src, { signedUrlTtlSeconds, cacheTtlMs })
    void promise.then(candidate => {
      if (!active || !alive.current || id !== requestId.current) return
      if (usableSource(candidate)) {
        if (recoverySource) { failed.current = false; repaired.current = false; setPhase('loading') }
        setSource(candidate)
      }
      else { failed.current = true; setPhase('error') }
    }).catch(() => { if (active && alive.current && id === requestId.current) { failed.current = true; setPhase('error') } })
    return () => { active = false }
  }, [src, source, signedUrlTtlSeconds, cacheTtlMs])

  const refresh = useCallback(async (): Promise<boolean> => {
    if (!src || repairing.current) return true
    repairing.current = true
    const id = ++requestId.current
    setPhase('loading')
    try {
      const candidate = await resolveStorageUrls(src, { signedUrlTtlSeconds, cacheTtlMs, forceRefresh: isStorageReference(src) })
      if (!alive.current || id !== requestId.current) return true
      if (!usableSource(candidate)) throw new Error('image-unavailable')
      failed.current = false
      setSource(candidate)
      setAttempt(value => value + 1)
      return true
    } catch {
      if (!alive.current || id !== requestId.current) return true
      failed.current = true
      setPhase('error')
      return false
    } finally { if (id === requestId.current) repairing.current = false }
  }, [src, signedUrlTtlSeconds, cacheTtlMs])

  useEffect(() => {
    if (retryKey === lastRetry.current) return
    lastRetry.current = retryKey
    repaired.current = true
    void refresh()
  }, [retryKey, refresh])

  const handleError = useCallback((event: SyntheticEvent<HTMLImageElement, Event>) => {
    if (!alive.current) return
    if (src && isStorageReference(src) && !repaired.current) {
      repaired.current = true
      void refresh().then(success => { if (!success && alive.current) onError?.(event) })
    } else {
      failed.current = true
      setPhase('error')
      onError?.(event)
    }
  }, [src, refresh, onError])

  return <img {...props} key={attempt} src={source} onError={handleError} onLoad={event => {
    if (!alive.current) return
    failed.current = false
    setPhase('ready')
    onLoad?.(event)
  }} />
}
