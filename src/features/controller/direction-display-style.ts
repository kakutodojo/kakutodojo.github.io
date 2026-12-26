export const DIRECTION_DISPLAY_STYLE = {
  PAD: 'pad',
  CIRCULAR: 'circular',
  GATE: 'gate',
} as const

export type DirectionDisplayStyle = typeof DIRECTION_DISPLAY_STYLE[keyof typeof DIRECTION_DISPLAY_STYLE]
