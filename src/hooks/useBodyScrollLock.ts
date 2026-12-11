import { useLayoutEffect } from 'react'

type BodyStyleSnapshot = {
  position: string
  top: string
  left: string
  right: string
  width: string
  overflow: string
  paddingRight: string
  rootScrollBehavior: string
  scrollX: number
  scrollY: number
}

let lockDepth = 0
let snapshot: BodyStyleSnapshot | null = null

function restoreBodyScroll(): void {
  if (lockDepth === 0) return
  lockDepth -= 1
  if (lockDepth > 0 || !snapshot) return

  const body = document.body
  const root = document.documentElement
  const saved = snapshot
  snapshot = null

  body.style.position = saved.position
  body.style.top = saved.top
  body.style.left = saved.left
  body.style.right = saved.right
  body.style.width = saved.width
  body.style.overflow = saved.overflow
  body.style.paddingRight = saved.paddingRight

  window.scrollTo(saved.scrollX, saved.scrollY)
  root.style.scrollBehavior = saved.rootScrollBehavior
}

function lockBodyScroll(): () => void {
  lockDepth += 1
  if (lockDepth > 1) return restoreBodyScroll

  const body = document.body
  const root = document.documentElement
  const scrollX = window.scrollX
  const scrollY = window.scrollY
  const scrollbarGap = Math.max(0, window.innerWidth - root.clientWidth)

  snapshot = {
    position: body.style.position,
    top: body.style.top,
    left: body.style.left,
    right: body.style.right,
    width: body.style.width,
    overflow: body.style.overflow,
    paddingRight: body.style.paddingRight,
    rootScrollBehavior: root.style.scrollBehavior,
    scrollX,
    scrollY,
  }

  root.style.scrollBehavior = 'auto'
  body.style.position = 'fixed'
  body.style.top = `-${scrollY}px`
  body.style.left = `-${scrollX}px`
  body.style.right = '0'
  body.style.width = '100%'
  body.style.overflow = 'hidden'
  if (scrollbarGap > 0) {
    body.style.paddingRight = snapshot.paddingRight
      ? `calc(${snapshot.paddingRight} + ${scrollbarGap}px)`
      : `${scrollbarGap}px`
  }

  return restoreBodyScroll
}

export function useBodyScrollLock(active: boolean): void {
  useLayoutEffect(() => {
    if (!active || typeof document === 'undefined') return
    return lockBodyScroll()
  }, [active])
}
