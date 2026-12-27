export const SEQUENCE_CHECK = {
  BUTTON_WINDOW: 'button-window',
  CANCEL_WINDOW: 'cancel-window',
  CHARGE_TO_BUTTON: 'charge-to-button',
  CHORD_WINDOW: 'chord-window',
  DIRECTION_STEP_GAP: 'direction-step-gap',
  DOUBLE_TAP_HOLD: 'double-tap-hold',
  DOUBLE_TAP_NEUTRAL: 'double-tap-neutral',
  DOUBLE_TAP_DIRECTION: 'double-tap-direction',
  HELD_BUTTONS: 'held-buttons',
  HOLD_DURATIONS: 'hold-durations',
  MISSING_DIRECTION: 'missing-direction',
  STAGE_GAPS: 'stage-gaps',
  TURN_DURATION: 'turn-duration',
} as const

export const DISALLOWED_INPUT_COUNTS = { actual: 1, allowed: 0 } as const

export type SequenceCheck = typeof SEQUENCE_CHECK[keyof typeof SEQUENCE_CHECK]
