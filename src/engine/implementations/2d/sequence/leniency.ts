export const LENIENCY = {
  SKIPPED_DIAGONAL: 'skipped-diagonal',
  EARLY_BUTTON: 'early-button',
  NEGATIVE_EDGE: 'negative-edge',
} as const

export type Leniency = typeof LENIENCY[keyof typeof LENIENCY]
