export type DirectionInput = {
  id: string
  label: string
  symbol: string
  mirror: string
}

export type DirectionNotation = {
  neutral: string
  directions: DirectionInput[]
}

export type InputFrame = {
  direction: string
  actions: string[]
}

export type InputHistoryEntry = InputFrame & {
  frames: number
}
