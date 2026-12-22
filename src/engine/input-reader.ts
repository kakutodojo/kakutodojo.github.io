import type {
  CommandDefinition,
  Direction,
  InputReadContext,
  InputReaderDefinition,
  InputReadResult,
  PlayerInputFrame,
  PlayerState,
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
  }[]
}

export type InputReaderMetadata<TFacing = unknown> = {
  describeCommand?: (command: CommandDefinition) => CommandDescription | undefined
  describeDirection?: (direction: Direction, facing: TFacing) => string | undefined
  getRequiredHistoryFrames?: (definition: InputReaderDefinition) => number | undefined
}
