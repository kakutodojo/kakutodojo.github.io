import type { CommandDefinition, InputReaderDefinition, InputReadRange, MatchedInput, PlayerState } from '@/engine'

export type EarlyInput = {
  inputs: MatchedInput[]
  framesEarly: number
}

export type MissedCheck = {
  check: string
  stage: number
  tick: number
  // Early timing uses negative offsets.
  actual: number
  allowed: number
}

export type FailedTry = Pick<TargetAnalysis, 'stage' | 'matched' | 'missed' | 'directionsComplete'>

export type TargetAnalysis = {
  commandId: string
  completed: boolean
  stage: number
  directionsComplete?: true
  stageCount: number
  matched: MatchedInput[]
  startTick?: number
  totalFrames?: number
  leniencyUsed?: string[]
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
