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

export const INPUT_REF_KIND = {
  direction: 'direction',
  action: 'action',
} as const

export type InputRefKind = typeof INPUT_REF_KIND[keyof typeof INPUT_REF_KIND]

export type InputRef = {
  kind: InputRefKind
  id: string
}

export const EDDIEINPUT_STEP_KIND = {
  wait: 'wait',
  input: 'input',
} as const

export type EddieinputInputStep = {
  kind: typeof EDDIEINPUT_STEP_KIND.input
  start: number
  token: string
  neutral: boolean
  holds: InputRef[]
  releases: InputRef[]
  taps: InputRef[]
}

export type EddieinputWaitStep = {
  kind: typeof EDDIEINPUT_STEP_KIND.wait
  start: number
  frames: number
}

export type EddieinputStep = EddieinputInputStep | EddieinputWaitStep

export type EddieinputParseResult = {
  frames: InputFrame[]
  steps: EddieinputStep[]
}
