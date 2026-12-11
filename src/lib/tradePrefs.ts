import { upsertDoc } from "../desktop/documents"

export type OptionalTradeField =
  | 'entry'
  | 'exit'
  | 'stop'
  | 'takeProfit'
  | 'size'
  | 'result'
  | 'rr'
  | 'riskPct'
  | 'setup'
  | 'notes'

export type TradeFieldPrefs = Record<OptionalTradeField, boolean>

export const FIELD_DEFS: { id: OptionalTradeField; labelKey: string; hintKey: string }[] = [
  { id: 'entry',       labelKey: 'settings.fields.label.entry',      hintKey: 'settings.fields.hint.entry'      },
  { id: 'exit',        labelKey: 'settings.fields.label.exit',       hintKey: 'settings.fields.hint.exit'       },
  { id: 'stop',        labelKey: 'settings.fields.label.stop',       hintKey: 'settings.fields.hint.stop'       },
  { id: 'takeProfit',  labelKey: 'settings.fields.label.takeProfit', hintKey: 'settings.fields.hint.takeProfit' },
  { id: 'size',        labelKey: 'settings.fields.label.size',       hintKey: 'settings.fields.hint.size'       },
  { id: 'result',      labelKey: 'settings.fields.label.result',     hintKey: 'settings.fields.hint.result'     },
  { id: 'riskPct',     labelKey: 'settings.fields.label.riskPct',    hintKey: 'settings.fields.hint.riskPct'    },
  { id: 'rr',          labelKey: 'settings.fields.label.rr',         hintKey: 'settings.fields.hint.rr'         },
  { id: 'setup',       labelKey: 'settings.fields.label.setup',      hintKey: 'settings.fields.hint.setup'      },
  { id: 'notes',       labelKey: 'settings.fields.label.notes',      hintKey: 'settings.fields.hint.notes'      },
]

export const DEFAULT_TRADE_PREFS: TradeFieldPrefs = {
  entry:      true,
  exit:       true,
  stop:       true,
  takeProfit: true,
  size:       true,
  result:     true,
  rr:         true,
  riskPct:    true,
  setup:      true,
  notes:      true,
}

export async function updateTradePrefs(patch: Partial<TradeFieldPrefs>): Promise<void> {
  await upsertDoc('settings', 'tradePrefs', patch)
}
