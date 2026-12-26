export const DIRECTION_DISPLAY_STYLE = {
  PAD: 'pad',
  CIRCULAR: 'circular',
  GATE: 'gate',
} as const

export type DirectionDisplayStyle = typeof DIRECTION_DISPLAY_STYLE[keyof typeof DIRECTION_DISPLAY_STYLE]

export const DIRECTION_DISPLAY_STYLE_LABELS: Readonly<Record<DirectionDisplayStyle, string>> = {
  [DIRECTION_DISPLAY_STYLE.PAD]: 'Pad',
  [DIRECTION_DISPLAY_STYLE.CIRCULAR]: 'Stick',
  [DIRECTION_DISPLAY_STYLE.GATE]: 'Gated stick',
}
