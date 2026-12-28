import type { ButtonEdge, CommandDefinition, InputReaderDefinition, InputReadRange, MatchedInput, PlayerState } from '@/engine'

export type EarlyInput = {
  inputs: MatchedInput[]
  framesEarly: number
}

export type MeasuredButton = { button: string; edge: ButtonEdge }

export type MeasuredInputs = {
  direction?: string
  nextDirection?: string
  buttons?: MeasuredButton[]
  heldInput?: string
}

export type MissedCheck = {
  check: string
  stage: number
  tick: number
  // Early timing uses negative offsets.
  actual: number
  allowed: number
  inputs?: MeasuredInputs
}

type StageHold = {
  input: string
  heldFrames: number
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
