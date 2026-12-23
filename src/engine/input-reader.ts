import type {
  CommandDefinition,
  Direction,
  InputReadContext,
  InputReaderDefinition,
  InputReadResult,
  PlayerInputFrame,
  PlayerState,
  RecognizedCommand,
} from './types'

export type InputReaderStrategy<TPlayer extends PlayerState<unknown> = PlayerState> = (
  definition: InputReaderDefinition,
  player: TPlayer,
  input: PlayerInputFrame,
  context: InputReadContext,
) => InputReadResult

export type DirectionDescription = {
  pattern: string
  steps?: {
    accepts?: string[]
    region?: string
    minHoldFrames?: number
    maxHoldFrames?: number
  }[]
  alternatives?: DirectionDescription[]
  exampleSteps?: string[]
  properties?: Record<string, string | number | boolean>
}

export type CommandDescription = {
  stages: {
    directions?: DirectionDescription
    // Together in one stage, one entry per trigger.
    buttons?: {
      groups: string[][]
      trigger: string
    }[]
    minGapFromPrevious?: number
    maxGapFromPrevious?: number
  }[]
}

// Zero-based and inclusive.
export type StageRange = {
  from: number
  to: number
}

export type InputReaderMetadata<TFacing = unknown> = {
  describeCommand?: (command: CommandDefinition) => CommandDescription | undefined
  describeDirection?: (direction: Direction, facing: TFacing) => string | undefined
  getRequiredHistoryFrames?: (definition: InputReaderDefinition) => number | undefined
  getIdealFrames?: (command: CommandDefinition, resetAfterStages?: readonly number[]) => number
  selectStages?: (command: CommandDefinition, range: StageRange) => CommandDefinition
  selectStagePress?: (command: CommandDefinition, stage: number) => CommandDefinition
  hasSameInput?: (first: CommandDefinition, second: CommandDefinition) => boolean
  getReplacementFrames?: (definition: InputReaderDefinition) => number
  // Window for cancelling the move started by this command’s buttons.
  getCancelFrames?: (command: CommandDefinition) => number
}

type CommandIdentity = Pick<RecognizedCommand, 'commandId' | 'tick'>

export function isSameCommand(first: CommandIdentity, second: CommandIdentity): boolean {
  return first.commandId === second.commandId && first.tick === second.tick
}

export function dropReplacedCommands(recognized: readonly RecognizedCommand[]): RecognizedCommand[] {
  return recognized.filter((move) => !recognized.some(({ replaces }) => replaces !== undefined && isSameCommand(replaces, move)))
}
