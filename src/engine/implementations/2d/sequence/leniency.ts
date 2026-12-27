export const LENIENCY = {
  SKIPPED_DIAGONAL: 'skipped-diagonal',
  EARLY_BUTTON: 'early-button',
  NEGATIVE_EDGE: 'negative-edge',
} as const

type Leniency = typeof LENIENCY[keyof typeof LENIENCY]

// The button window handles early presses.
export type RequestedLeniency = Exclude<Leniency, typeof LENIENCY.EARLY_BUTTON>
