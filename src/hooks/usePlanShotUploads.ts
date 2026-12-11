import { useCallback, useEffect, useRef, useState } from 'react'
import { uploadImage } from "../desktop/media"
import { newShotId, type PlanShot } from '../lib/tradingPlans'
import { useT } from './useT'
import { isReadonlyDemo } from '../lib/demoSession'

/* Getting chart images into a plan: file picker, drag & drop, clipboard paste.
 * Shared by the TDA board and the update composer. */

interface Args {
  shots: PlanShot[]
  onChange: (shots: PlanShot[]) => void
  /* Storage folder — the plan id. */
  folder: string
  max: number
  /* Two of these can be mounted at once (the TDA board and the update
   * composer). Only one may claim the clipboard. */
  pasteEnabled?: boolean
}

export function usePlanShotUploads({ shots, onChange, folder, max, pasteEnabled = true }: Args) {
  const { t } = useT()
  const fileRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  /* Keep what the paste listener closes over fresh without rebinding it on
   * every keystroke in a caption. */
  const stateRef = useRef({ shots, onChange })
  stateRef.current = { shots, onChange }

  const addFiles = useCallback(
    async (files: File[]) => {
      if (isReadonlyDemo()) return
      const images = files.filter((f) => f.type.startsWith('image/'))
      if (!images.length) return
      const room = max - stateRef.current.shots.length
      if (room <= 0) return
      setError(null)
      setUploading(true)
      try {
        const added: PlanShot[] = []
        for (const file of images.slice(0, room)) {
          try {
            const { url } = await uploadImage(file, folder)
            added.push({ id: newShotId(), url, timeframe: null, caption: '' })
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err)
            setError(msg === 'image-too-large' ? t('atm.errImageLarge') : msg)
          }
        }
        if (added.length) stateRef.current.onChange([...stateRef.current.shots, ...added])
      } finally {
        setUploading(false)
        if (fileRef.current) fileRef.current.value = ''
      }
    },
    [folder, max, t],
  )

  const addFilesRef = useRef(addFiles)
  addFilesRef.current = addFiles

  useEffect(() => {
    if (!pasteEnabled) return
    const onPaste = (e: ClipboardEvent) => {
      /* Text pasted into a caption carries no files — leave that event alone. */
      const files = Array.from(e.clipboardData?.files ?? [])
      if (!files.length) return
      e.preventDefault()
      void addFilesRef.current(files)
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [pasteEnabled])

  const pick = useCallback(() => fileRef.current?.click(), [])

  return { fileRef, uploading, error, addFiles, pick, full: shots.length >= max }
}
