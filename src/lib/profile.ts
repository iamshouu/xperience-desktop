import { upsertDoc } from "../desktop/documents"
import { getLang, localeOf } from './i18n'

export type Currency = 'USD' | 'EUR' | 'RUB' | 'USDT'

export const TIMEZONES = [
  'UTC',
  'Europe/Moscow',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'America/Los_Angeles',
  'Asia/Tokyo',
  'Asia/Shanghai',
  'Asia/Singapore',
  'Asia/Dubai',
  'Australia/Sydney',
] as const
export type Timezone = (typeof TIMEZONES)[number]

function detectTimezone(): Timezone {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
    return (TIMEZONES as readonly string[]).includes(tz) ? (tz as Timezone) : 'UTC'
  } catch {
    return 'UTC'
  }
}

export type ProfileVisibility = 'private' | 'public'
export const PROFILE_MARKETS = ['forex', 'metals', 'indices', 'crypto', 'stocks'] as const
export type ProfileMarket = (typeof PROFILE_MARKETS)[number]

export const PROFILE_LIMITS = {
  displayName: 60,
  handle: 20,
  traderTag: 32,
  bio: 420,
  quote: 420,
  socialLink: 500,
  asset: 20,
  assets: 40,
  markets: PROFILE_MARKETS.length,
  credentialTitle: 120,
  credentialIssuer: 120,
  credentialUrl: 2048,
  imageUrl: 4096,
  credentials: 24,
} as const

export type ProfileNameEffect =
  | 'none'
  | 'steel'
  | 'rainbow'
  | 'glitch'
  | 'neon'
  | 'gold'
  | 'ember'
  | 'frost'
  | 'typing'
  | 'blurred'
  | 'shuffle'
  | 'fuzzy'
  | 'glow'
  | 'sparks-cyan'
  | 'sparks-green'
  | 'sparks-pink'
  | 'sparks-red'
  | 'sparks-gold'
  | 'sparks-white'
export type ProfileBackgroundEffect = 'none' | 'snow' | 'rain' | 'lightning' | 'blur' | 'night' | 'aurora' | 'plasma' | 'dither'
export type ProfileEntranceEffect = 'none' | 'pop'
export type ProfileBorderEffect = 'none' | 'pulse' | 'trace'
export type ProfileCursorEffect = 'none' | 'trail' | 'sparks'
export type ProfileCredentialKind = 'certificate' | 'payout'

export interface ProfileSocials {
  website: string
  x: string
  telegram: string
  tradingView: string
}

export interface ProfileCredential {
  id: string
  kind: ProfileCredentialKind
  title: string
  issuer?: string
  date?: string
  amount?: number
  currency?: Currency
  url?: string
  image?: string
  imagePath?: string
}

export interface Profile {
  capital: number
  currency: Currency
  riskBudget: number
  timezone: Timezone
  handle?: string
  avatarColor?: string
  avatarPhoto?: string
  bannerPhoto?: string
  backgroundVideoUrl?: string
  backgroundPosterUrl?: string
  backgroundIntensity?: number
  nameEffect?: ProfileNameEffect
  nameGlow?: number
  backgroundEffect?: ProfileBackgroundEffect
  effectColor?: string
  profileEntranceEffect?: ProfileEntranceEffect
  profileBorderEffect?: ProfileBorderEffect
  profilePanelOpacity?: number
  profilePanelBlur?: number
  profileGlow?: number
  profileGradient?: boolean
  cursorEffect?: ProfileCursorEffect
  animatedTitle?: boolean
  displayName?: string
  traderTag?: string
  visibility?: ProfileVisibility
  bio?: string
  quote?: string
  experienceSince?: string
  markets?: string[]
  tradingAssets?: string[]
  capitalVisible?: boolean
  socials?: ProfileSocials
  credentials?: ProfileCredential[]
}

export const DEFAULT_PROFILE_EFFECT_COLOR = '#f2f2f2'
const LEGACY_PROFILE_EFFECT_COLORS = new Set(['#4da3ff', '#6850f2'])

export function profileEffectColor(value?: string): string {
  const color = /^#[0-9a-f]{6}$/i.test(value ?? '')
    ? value!.toLowerCase()
    : DEFAULT_PROFILE_EFFECT_COLOR
  return LEGACY_PROFILE_EFFECT_COLORS.has(color) ? DEFAULT_PROFILE_EFFECT_COLOR : color
}

export const DEFAULT_PROFILE: Profile = {
  capital: 10000,
  currency: 'USD',
  riskBudget: 3.0,
  timezone: detectTimezone(),
  displayName: 'Trader',
  traderTag: 'TRADER',
  visibility: 'private',
  backgroundIntensity: 38,
  nameEffect: 'none',
  nameGlow: 68,
  backgroundEffect: 'none',
  effectColor: DEFAULT_PROFILE_EFFECT_COLOR,
  profileEntranceEffect: 'none',
  profileBorderEffect: 'none',
  profilePanelOpacity: 72,
  profilePanelBlur: 20,
  profileGlow: 16,
  profileGradient: false,
  cursorEffect: 'none',
  animatedTitle: false,
  bio: '',
  quote: '',
  experienceSince: '',
  markets: ['forex'],
  tradingAssets: [],
  capitalVisible: true,
  socials: {
    website: '',
    x: '',
    telegram: '',
    tradingView: '',
  },
  credentials: [],
}

export function profileEffectRgb(value?: string): string {
  const color = profileEffectColor(value)
  return [color.slice(1, 3), color.slice(3, 5), color.slice(5, 7)].map((part) => parseInt(part, 16)).join(' ')
}

export const AVATAR_COLORS = [
  DEFAULT_PROFILE_EFFECT_COLOR,
  '#818cf8',
  '#a78bfa',
  '#22d3ee',
  '#f472b6',
  '#5eead4',
  '#fbbf24',
  '#94a3b8',
]

export function sanitizeHandle(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9_.]/g, '')
    .slice(0, PROFILE_LIMITS.handle)
}

function sanitizeProfileText(value: unknown, maxLength: number): string {
  return typeof value === 'string'
    ? [...value]
        .filter((character) => {
          const codePoint = character.codePointAt(0) ?? 0
          return codePoint === 9 || codePoint === 10 || codePoint === 13 || (codePoint >= 32 && codePoint !== 127)
        })
        .join('')
        .trim()
        .slice(0, maxLength)
    : ''
}

function isProfileRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function normalizeProfileSocials(value: unknown): ProfileSocials {
  const socials = isProfileRecord(value) ? value : {}
  return {
    website: sanitizeProfileText(socials.website, PROFILE_LIMITS.socialLink),
    x: sanitizeProfileText(socials.x, PROFILE_LIMITS.socialLink),
    telegram: sanitizeProfileText(socials.telegram, PROFILE_LIMITS.socialLink),
    tradingView: sanitizeProfileText(socials.tradingView, PROFILE_LIMITS.socialLink),
  }
}

function normalizeAssets(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  const assets = new Set<string>()
  for (const item of value) {
    if (typeof item !== 'string') continue
    const asset = item.trim().toUpperCase().replace(/[^A-Z0-9._:/-]/g, '').slice(0, PROFILE_LIMITS.asset)
    if (asset) assets.add(asset)
    if (assets.size >= PROFILE_LIMITS.assets) break
  }
  return [...assets]
}

function normalizeMarkets(value: unknown): ProfileMarket[] {
  if (!Array.isArray(value)) return []
  const markets = new Set<ProfileMarket>()
  for (const item of value) {
    if (typeof item === 'string' && (PROFILE_MARKETS as readonly string[]).includes(item)) {
      markets.add(item as ProfileMarket)
    }
    if (markets.size >= PROFILE_LIMITS.markets) break
  }
  return [...markets]
}

function normalizeCredentials(value: unknown): ProfileCredential[] {
  if (!Array.isArray(value)) return []
  const currencies: Currency[] = ['USD', 'EUR', 'RUB', 'USDT']
  const credentials: ProfileCredential[] = []
  for (const item of value) {
    if (!isProfileRecord(item)) continue
    const title = sanitizeProfileText(item.title, PROFILE_LIMITS.credentialTitle)
    if (!title) continue
    const numericAmount = typeof item.amount === 'number' && Number.isFinite(item.amount)
      ? Math.min(Math.max(item.amount, 0), 1_000_000_000_000)
      : undefined
    const date = typeof item.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date) ? item.date : undefined
    const currency = typeof item.currency === 'string' && currencies.includes(item.currency as Currency)
      ? item.currency as Currency
      : undefined
    credentials.push({
      id: sanitizeProfileText(item.id, PROFILE_LIMITS.credentialTitle) || String(credentials.length + 1),
      kind: item.kind === 'payout' ? 'payout' : 'certificate',
      title,
      issuer: sanitizeProfileText(item.issuer, PROFILE_LIMITS.credentialIssuer) || undefined,
      date,
      amount: numericAmount,
      currency,
      url: sanitizeProfileText(item.url, PROFILE_LIMITS.credentialUrl) || undefined,
      image: sanitizeProfileText(item.image, PROFILE_LIMITS.imageUrl) || undefined,
      imagePath: sanitizeProfileText(item.imagePath, PROFILE_LIMITS.imageUrl) || undefined,
    })
    if (credentials.length >= PROFILE_LIMITS.credentials) break
  }
  return credentials
}

/** Keeps profile documents safe when updates originate outside the settings form. */
export function normalizeProfilePatch(patch: Partial<Profile>): Partial<Profile> {
  const normalized: Partial<Profile> = { ...patch }
  const has = <Key extends keyof Profile>(key: Key) => Object.prototype.hasOwnProperty.call(patch, key)

  if (has('displayName')) normalized.displayName = sanitizeProfileText(patch.displayName, PROFILE_LIMITS.displayName)
  if (has('handle')) normalized.handle = sanitizeHandle(typeof patch.handle === 'string' ? patch.handle : '')
  if (has('traderTag')) normalized.traderTag = sanitizeProfileText(patch.traderTag, PROFILE_LIMITS.traderTag)
  if (has('bio')) normalized.bio = sanitizeProfileText(patch.bio, PROFILE_LIMITS.bio)
  if (has('quote')) normalized.quote = sanitizeProfileText(patch.quote, PROFILE_LIMITS.quote)
  if (has('experienceSince')) normalized.experienceSince = typeof patch.experienceSince === 'string' && /^\d{4}-\d{2}$/.test(patch.experienceSince)
    ? patch.experienceSince
    : ''
  if (has('markets')) normalized.markets = normalizeMarkets(patch.markets)
  if (has('tradingAssets')) normalized.tradingAssets = normalizeAssets(patch.tradingAssets)
  if (has('socials')) normalized.socials = normalizeProfileSocials(patch.socials)
  if (has('credentials')) normalized.credentials = normalizeCredentials(patch.credentials)
  if (has('avatarPhoto')) normalized.avatarPhoto = sanitizeProfileText(patch.avatarPhoto, PROFILE_LIMITS.imageUrl)
  if (has('bannerPhoto')) normalized.bannerPhoto = sanitizeProfileText(patch.bannerPhoto, PROFILE_LIMITS.imageUrl)
  if (has('backgroundVideoUrl')) normalized.backgroundVideoUrl = sanitizeProfileText(patch.backgroundVideoUrl, PROFILE_LIMITS.imageUrl)
  if (has('backgroundPosterUrl')) normalized.backgroundPosterUrl = sanitizeProfileText(patch.backgroundPosterUrl, PROFILE_LIMITS.imageUrl)

  return normalized
}

export async function updateProfile(patch: Partial<Profile>): Promise<void> {
  await upsertDoc('settings', 'profile', normalizeProfilePatch(patch))
}

const SYMBOLS: Record<Currency, string> = {
  USD: '$',
  EUR: '€',
  RUB: '₽',
  USDT: '$',
}

export function formatMoney(
  amount: number,
  currency: Currency,
  opts?: { compact?: boolean },
) {
  const locale = localeOf(getLang())
  const formatter = new Intl.NumberFormat(locale, {
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  })
  const value = formatter.format(amount)
  const symbol = SYMBOLS[currency]
  if (currency === 'RUB') return `${value} ${symbol}`
  if (currency === 'USDT' && !opts?.compact) return `${value} USDT`
  return `${symbol}${value}`
}

export function formatPrice(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—'
  return n.toLocaleString('en-US', { maximumFractionDigits: 5 })
}

export function formatSize(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—'
  return n.toLocaleString('en-US', { maximumFractionDigits: 2 })
}
