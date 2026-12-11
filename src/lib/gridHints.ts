const KEY = (name: string) => `xp.grid.count.${name}`
import { isReadonlyDemo } from './demoSession'
const MAX = 12

export function getGridHint(name: string): number {
  try {
    const v = Number(localStorage.getItem(KEY(name)))
    return Number.isFinite(v) && v > 0 ? Math.min(v, MAX) : 0
  } catch {
    return 0
  }
}

export function setGridHint(name: string, count: number): void {
  if (isReadonlyDemo()) return
  try {
    localStorage.setItem(KEY(name), String(Math.max(0, Math.min(count, MAX))))
  } catch {
    // storage unavailable (private mode / quota) — non-critical
  }
}
