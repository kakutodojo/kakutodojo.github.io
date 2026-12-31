import type { ButtonEdge, CommandDefinition, InputReaderDefinition, InputReadRange, MATCHED_INPUT_KIND, MatchedInput, PlayerState } from '@/engine'
import type { LengthGrading, MotionGrading } from './graders'

export type EarlyInput = {
  inputs: MatchedInput[]
  framesEarly: number
}

export type MeasuredButton = { button: string; edge: ButtonEdge }

export type MeasuredInputs = {
  direction?: string
  directionTick?: number
  nextDirection?: string
  buttons?: MeasuredButton[]
  heldInput?: string
}

export type TickSpan = { startTick: number; endTick: number }

export function toTickSpan(tick: number): TickSpan {
  return { startTick: tick, endTick: tick }
}

export type MissedCheck = {
  check: string
  stage: number
  tick: number
  // Early timing uses negative offsets.
  actual: number
  allowed: number
  inputs?: MeasuredInputs
  // A hold can be checked after its measured span.
  span?: TickSpan
}

export type CheckedLimit = MissedCheck & { tightest: number }

export type StageGrading = {
  stage: number
  lengths: ({ tick: number } & LengthGrading)[]
  motion?: MotionGrading
}

// An accepted spare (e.g. a third punch for PP) incurs no penalty.
export type ChordSpares = TickSpan & { buttons: string[] }

export type ButtonWindow = {
  stage: number
  referenceTick: number
  minOffset: number
  maxOffset: number
  buttonTick?: number
}

type StageHold = {
  input: string
  inputKind: Extract<MatchedInput, { kind: typeof MATCHED_INPUT_KIND.HOLD }>['inputKind']
  heldFrames: number
  span: TickSpan
  minFrames?: number
  maxFrames?: number
}

export type StageTiming = {
  startTick: number
  // Activation tick, before a hold completes.
  inputTick: number
  endTick: number
  gapFromPrevious?: number
  minGapFromPrevious?: number
  maxGapFromPrevious?: number
  idealGapFromPrevious?: number
  cancelledMove?: { frames: number; minFrames: number }
  holds: StageHold[]
}

export type FailedTry = Pick<TargetAnalysis, 'stage' | 'matched' | 'missed' | 'directionsComplete'>

export type TargetAnalysis = {
  commandId: string
  completed: boolean
  stage: number
  directionsComplete?: true
  stageCount: number
  matched: MatchedInput[]
  stageTimings: StageTiming[]
  buttonWindows?: ButtonWindow[]
  limits?: CheckedLimit[]
  gradings?: StageGrading[]
  chordSpares?: ChordSpares[]
  startTick?: number
  totalFrames?: number
  earlyInputs?: EarlyInput[]
  missed?: MissedCheck[]
  earlierTries?: FailedTry[]
  readerData?: Record<string, unknown>
}

export type TargetAnalyzer<TPlayer extends PlayerState<unknown> = PlayerState> = (
  target: CommandDefinition,
  definition: InputReaderDefinition,
  player: TPlayer,
  context: InputReadRange,
) => TargetAnalysis
