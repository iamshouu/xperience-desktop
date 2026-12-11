
export type OptionCategory = 'checklist' | 'mindsetBefore' | 'mindsetAfter' | 'mistakes'

type Store = Record<OptionCategory, string[]>

const STORAGE_KEY = 'x-perience:custom-options'
const CATEGORIES: OptionCategory[] = ['checklist', 'mindsetBefore', 'mindsetAfter', 'mistakes']

function empty(): Store {
  return { checklist: [], mindsetBefore: [], mindsetAfter: [], mistakes: [] }
}

function load(): Store {
  if (typeof localStorage === 'undefined') return empty()
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return empty()
    const parsed = JSON.parse(raw) as Partial<Record<OptionCategory, unknown>>
    const out = empty()
    for (const cat of CATEGORIES) {
      const v = parsed[cat]
      if (Array.isArray(v)) out[cat] = v.filter((x): x is string => typeof x === 'string')
    }
    return out
  } catch {
    return empty()
  }
}

function save(store: Store) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store))
  } catch {
    // storage unavailable (private mode / quota) — non-critical
  }
}

export function getCustomOptions(cat: OptionCategory): string[] {
  return load()[cat]
}

export function addCustomOption(cat: OptionCategory, label: string): string[] {
  const v = label.trim()
  const store = load()
  if (!v) return store[cat]
  const exists = store[cat].some((o) => o.toLowerCase() === v.toLowerCase())
  if (!exists) {
    store[cat] = [...store[cat], v]
    save(store)
  }
  return store[cat]
}

export function removeCustomOption(cat: OptionCategory, label: string): string[] {
  const store = load()
  store[cat] = store[cat].filter((o) => o !== label)
  save(store)
  return store[cat]
}
