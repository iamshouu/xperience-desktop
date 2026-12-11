interface LogoConfig {
  bg: string
  color: string
  symbol: string
}

interface Brand {
  label: string
  from: string
  to: string
}
const SP: Brand = { label: 'SPX', from: '#2f6fe0', to: '#123f8f' }
const FTSE: Brand = { label: 'UK', from: '#2563cc', to: '#0c3a80' }
const NIK: Brand = { label: 'JP', from: '#2a63cf', to: '#102f6e' }
const INDEX_BRAND: Record<string, Brand> = {
  SPX500: SP, SP500: SP, SPX: SP, US500: SP, ES: SP,
  UK100: FTSE, FTSE: FTSE, FTSE100: FTSE, UKX: FTSE,
  JP225: NIK, JPN225: NIK, NIKKEI: NIK, NK225: NIK, JPN: NIK,
}

function BrandDisc({ brand, size }: { brand: Brand; size: number }) {
  const len = brand.label.length
  const fontSize = Math.round(size * (len >= 3 ? 0.36 : len === 2 ? 0.46 : 0.55))
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold leading-none align-middle"
      style={{
        width: size,
        height: size,
        background: `linear-gradient(145deg, ${brand.from}, ${brand.to})`,
        color: '#fff',
        fontSize,
        letterSpacing: '0.01em',
        fontFamily: 'var(--font-mono, ui-monospace, monospace)',
      }}
      aria-hidden
    >
      {brand.label}
    </span>
  )
}


const LOGOS: Record<string, LogoConfig> = {
  BTC:    { bg: '#f7931a', color: '#fff', symbol: '₿' },
  ETH:    { bg: '#627eea', color: '#fff', symbol: 'Ξ' },
  SOL:    { bg: '#9945ff', color: '#fff', symbol: 'S' },
  USDT:   { bg: '#26a17b', color: '#fff', symbol: '₮' },
  USDC:   { bg: '#2775ca', color: '#fff', symbol: '$' },
  BNB:    { bg: '#f3ba2f', color: '#181818', symbol: 'B' },
  XRP:    { bg: '#23292f', color: '#fff', symbol: 'X' },
  ADA:    { bg: '#0033ad', color: '#fff', symbol: '₳' },
  DOGE:   { bg: '#c2a633', color: '#fff', symbol: 'Ð' },

  AAPL:   { bg: '#000000', color: '#fff', symbol: '' },
  MSFT:   { bg: '#0078d4', color: '#fff', symbol: 'M' },
  TSLA:   { bg: '#cc0000', color: '#fff', symbol: 'T' },
  NVDA:   { bg: '#76b900', color: '#fff', symbol: 'N' },
}

function baseOf(symbol: string): string {
  const s = symbol.trim().toUpperCase()
  if (/[/_-]/.test(s)) return s.split(/[/_-]/)[0]
  if (s.length === 6 && /^[A-Z]+$/.test(s)) {
    const head = s.slice(0, 3)
    if (LOGOS[head]) return head
  }
  for (const key of Object.keys(LOGOS)) {
    if (s.startsWith(key)) return key
  }
  return s
}

function fallbackInitials(symbol: string): string {
  const cleaned = symbol.replace(/[^A-Za-zА-Яа-я0-9]/g, '')
  if (!cleaned) return '?'
  return cleaned.slice(0, 2).toUpperCase()
}

export default function TickerLogo({
  symbol,
  size = 22,
}: {
  symbol: string
  size?: number
}) {
  const key = baseOf(symbol)
  const brand = INDEX_BRAND[key]
  if (brand) return <BrandDisc brand={brand} size={size} />

  const cfg = LOGOS[key]
  if (cfg) {
    const fontSize = Math.round(size * 0.55)
    return (
      <span
        className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold leading-none"
        style={{
          height: size,
          width: size,
          background: cfg.bg,
          color: cfg.color,
          fontSize: cfg.symbol.length > 1 ? fontSize - 3 : fontSize,
        }}
        aria-hidden
      >
        {cfg.symbol || fallbackInitials(symbol)}
      </span>
    )
  }

  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-[rgb(var(--overlay)/0.07)] text-ink-100"
      style={{
        height: size,
        width: size,
        fontSize: Math.round(size * 0.4),
      }}
      aria-hidden
    >
      {fallbackInitials(symbol)}
    </span>
  )
}
