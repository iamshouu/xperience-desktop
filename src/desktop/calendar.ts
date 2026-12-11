export type EconImpact = 'high' | 'medium' | 'low' | 'holiday'
export interface EconEvent {
  id: string; ts: number; title: string; currency: string; impact: EconImpact
  forecast: string | null; previous: string | null; actual: string | null
}

export const readCachedCalendar = () => null
export async function fetchEconCalendar(): Promise<EconEvent[]> { return [] }
