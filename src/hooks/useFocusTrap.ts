import { useEffect, useRef, type RefObject } from 'react'

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

function focusWithoutScrolling(element: HTMLElement | null | undefined): void {
  if (!element) return
  try {
    element.focus({ preventScroll: true })
  } catch {
    element.focus()
  }
}

export function useFocusTrap<T extends HTMLElement>(
  ref: RefObject<T | null>,
  active: boolean,
): void {
  const restoreRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!active) return
    const node = ref.current
    if (!node) return

    restoreRef.current = document.activeElement as HTMLElement | null

    const items = () =>
      Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.offsetParent !== null || el === document.activeElement,
      )

    if (!node.contains(document.activeElement)) {
      const preferred = node.querySelector<HTMLElement>('[data-dialog-initial-focus="true"]')
      const first = items()[0]
      focusWithoutScrolling(preferred ?? first ?? node)
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return
      const list = items()
      if (list.length === 0) {
        e.preventDefault()
        focusWithoutScrolling(node)
        return
      }
      const first = list[0]
      const last = list[list.length - 1]
      const el = document.activeElement
      if (e.shiftKey) {
        if (el === first || !node.contains(el)) {
          e.preventDefault()
          focusWithoutScrolling(last)
        }
      } else if (el === last || !node.contains(el)) {
        e.preventDefault()
        focusWithoutScrolling(first)
      }
    }

    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('keydown', onKey, true)
      focusWithoutScrolling(restoreRef.current)
    }
  }, [active, ref])
}
