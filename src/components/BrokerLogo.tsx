import type { BrokerMeta } from '../lib/brokers'

export default function BrokerLogo({ broker, size = 28 }: { broker: BrokerMeta; size?: number }) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-md font-semibold leading-none"
      style={{ height: size, width: size, background: broker.accent, color: '#0a0a0a', fontSize: size * 0.36 }}
      aria-hidden
    >
      {broker.mark}
    </span>
  )
}
