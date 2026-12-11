export type FirstStepsFlags = {
  dashboardVisited: boolean
  dashboardCustomized: boolean
  calendarVisited: boolean
}

const STORAGE_PREFIX = 'x-perience:first-steps:v1:'
const CHANGE_EVENT = 'x-perience:first-steps-change'

/** Emitted only after a user actually changes dashboard visibility or order. */
export const DASHBOARD_CUSTOMIZED_EVENT = 'x-perience:dashboard-customized'

const EMPTY_FLAGS: FirstStepsFlags = {
  dashboardVisited: false,
  dashboardCustomized: false,
  calendarVisited: false,
}

function storageKey(uid: string): string {
  return `${STORAGE_PREFIX}${uid}`
}

export function readFirstStepsFlags(uid: string): FirstStepsFlags {
  try {
    const raw = localStorage.getItem(storageKey(uid))
    if (!raw) return EMPTY_FLAGS
    const value = JSON.parse(raw) as Partial<FirstStepsFlags>
    return {
      dashboardVisited: value.dashboardVisited === true,
      dashboardCustomized: value.dashboardCustomized === true,
      calendarVisited: value.calendarVisited === true,
    }
  } catch {
    return EMPTY_FLAGS
  }
}

export function markFirstStepFlag(uid: string, flag: keyof FirstStepsFlags): void {
  const current = readFirstStepsFlags(uid)
  if (current[flag]) return
  const next = { ...current, [flag]: true }
  try {
    localStorage.setItem(storageKey(uid), JSON.stringify(next))
  } catch {
    // The checklist still works from live journal data when storage is unavailable.
  }
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: { uid } }))
}

export function subscribeFirstSteps(uid: string, listener: () => void): () => void {
  const onChange = (event: Event) => {
    const detail = (event as CustomEvent<{ uid?: string }>).detail
    if (!detail?.uid || detail.uid === uid) listener()
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key === storageKey(uid)) listener()
  }
  window.addEventListener(CHANGE_EVENT, onChange)
  window.addEventListener('storage', onStorage)
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange)
    window.removeEventListener('storage', onStorage)
  }
}

export function announceDashboardCustomized(): void {
  window.dispatchEvent(new CustomEvent(DASHBOARD_CUSTOMIZED_EVENT))
}
