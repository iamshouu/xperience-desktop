export type ShareOrientation = 'vertical' | 'horizontal'

export interface PnlCardOptions {
  showEntryPrice: boolean
  showLastPrice: boolean
  showVolume: boolean
  showDates: boolean
  showHoldTime: boolean
  showNickname: boolean
  showWatermark: boolean
}

export const DEFAULT_PNL_CARD_OPTIONS: PnlCardOptions = {
  showEntryPrice: true,
  showLastPrice: true,
  showVolume: true,
  showDates: true,
  showHoldTime: true,
  showNickname: true,
  showWatermark: true,
}

const PNL_CARD_OPTIONS_PREFIX = 'x-perience:pnl-card-options:'

export function readPnlCardOptions(scope: string): PnlCardOptions {
  if (typeof window === 'undefined') return DEFAULT_PNL_CARD_OPTIONS
  try {
    const raw = window.localStorage.getItem(`${PNL_CARD_OPTIONS_PREFIX}${scope}`)
    if (!raw) return DEFAULT_PNL_CARD_OPTIONS
    const parsed = JSON.parse(raw) as Partial<PnlCardOptions>
    return { ...DEFAULT_PNL_CARD_OPTIONS, ...parsed }
  } catch {
    return DEFAULT_PNL_CARD_OPTIONS
  }
}

export function writePnlCardOptions(scope: string, options: PnlCardOptions): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(`${PNL_CARD_OPTIONS_PREFIX}${scope}`, JSON.stringify(options))
  } catch {
    // Local storage can be unavailable in private browsing. The controls still work for the session.
  }
}

export const CARD_SIZES: Record<ShareOrientation, { w: number; h: number }> = {
  vertical: { w: 925, h: 1388 },
  horizontal: { w: 960, h: 600 },
}

export const PNL_CARD_REFERENCE = '/brand/pnl-card-reference.svg'
export const SHARE_CARD_ASSETS = [PNL_CARD_REFERENCE] as const
