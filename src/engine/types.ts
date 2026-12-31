import { SOCD_RESOLUTION } from './directions'

export const AXIS_NEGATIVE = -1
export const AXIS_NEUTRAL = 0
export const AXIS_POSITIVE = 1
export type AxisDirection = typeof AXIS_NEGATIVE | typeof AXIS_NEUTRAL | typeof AXIS_POSITIVE

export type Direction = Partial<Record<string, AxisDirection>>

type SocdResolution = typeof SOCD_RESOLUTION[keyof typeof SOCD_RESOLUTION]

export type DirectionalAxisInput<TSocd extends string = SocdResolution> = {
  positiveControl: string
  negativeControl: string
  positive?: string | null
  negative?: string | null
  socd?: TSocd
}

export type DirectionalInputDefinition<TAxis extends DirectionalAxisInput<string> = DirectionalAxisInput> = Partial<Record<string, TAxis>>

export type DirectionalButtonState = {
  held: string[]
  pressed: string[]
  released: string[]
}

export const INPUT_EDGE_KIND = {
  BUTTON: 'button',
  CONTROL: 'control',
} as const

export const INPUT_EDGE_SOURCE = {
  EVENT: 'event',
  POLLED: 'polled',
} as const

export type InputEdge = {
  input: string
  inputKind: typeof INPUT_EDGE_KIND[keyof typeof INPUT_EDGE_KIND]
  change: ButtonEdge
  timeMs: number
  source: typeof INPUT_EDGE_SOURCE[keyof typeof INPUT_EDGE_SOURCE]
}

export type InputSourceHold = Pick<InputEdge, 'source'> & {
  sourceId: string
  inputs: Pick<InputEdge, 'input' | 'inputKind'>[]
  startMs: number
  endMs?: number
}

export type InputTiming = {
  sampledTick: number
  sampledAtMs: number
  edges: InputEdge[]
  sourceHolds?: InputSourceHold[]
}

export type PlayerInputFrame = {
  direction: Direction
  directionalButtons?: DirectionalButtonState
  directionalActions?: string[]
  held: string[]
  pressed: string[]
  released: string[]
  timing?: InputTiming
}

export type InputHistorySample<TFacing = unknown> = {
  tick: number
  direction: Direction
  pressed: string[]
  held: string[]
  released: string[]
  facing: TFacing
  directionalButtons?: DirectionalButtonState
  directionalActions?: string[]
  timing?: InputTiming
}

type InputRunSample = {
  direction: Direction
  held: string[]
  startTick: number
  frames: number
}

export type PlayerState<TFacing = unknown> = {
  id: string
  facing: TFacing
  directionalButtonOrder?: Partial<Record<string, { tick: number; index: number }>>
  buttonHoldStartTicks: Record<string, number>
  axisHoldStartTicks: Record<string, number>
  lastInput: PlayerInputFrame
  inputHistory: InputHistorySample<TFacing>[]
  inputRuns: InputRunSample[]
  systems?: Record<string, unknown>
}

export type SessionState<TPlayer extends PlayerState<unknown> = PlayerState> = {
  tick: number
  seed: number
  randomState: readonly number[]
  players: TPlayer[]
  systems?: Record<string, unknown>
}

export type CommandDefinition = {
  id: string
  kind: string
  [key: string]: unknown
}

export type InputReaderDefinition = {
  id: string
  kind: string
  config?: Record<string, unknown>
  commands: CommandDefinition[]
}

export const MATCHED_INPUT_KIND = {
  DIRECTION: 'direction',
  BUTTON: 'button',
  HOLD: 'hold',
} as const

export const BUTTON_EDGE = {
  PRESS: 'press',
  RELEASE: 'release',
} as const

export type ButtonEdge = typeof BUTTON_EDGE[keyof typeof BUTTON_EDGE]

export type MatchedInput =
  | {
    kind: typeof MATCHED_INPUT_KIND.DIRECTION
    stage: number
    step: string
    tick: number
    durationFrames: number
    gapFromPrevious?: number
    // Requires a frame without this direction first.
    fresh?: true
    // Off-route directions add time without advancing the motion.
    optional?: true
  }
  | {
    kind: typeof MATCHED_INPUT_KIND.BUTTON
    stage: number
    button: string
    tick: number
    trigger: ButtonEdge
  }
  | {
    kind: typeof MATCHED_INPUT_KIND.HOLD
    stage: number
    inputKind: typeof MATCHED_INPUT_KIND.BUTTON | typeof MATCHED_INPUT_KIND.DIRECTION
    input: string
    startTick: number
    endTick?: number
    heldFrames: number
  }

export type RecognizedCommand = {
  commandId: string
  tick: number
  matched: MatchedInput[]
  replaces?: { commandId: string; tick: number }
}

export type InputReadResult = {
  direction?: string
  recognized: RecognizedCommand[]
}

export type InputReadContext = {
  tick: number
  minSampleTick?: number
  // Commands since minSampleTick track consumed inputs.
  recognized?: readonly RecognizedCommand[]
}

export type InputReadRange = Pick<InputReadContext, 'tick' | 'minSampleTick'>

export const NEUTRAL_INPUT: PlayerInputFrame = {
  direction: {},
  held: [],
  pressed: [],
  released: [],
}
