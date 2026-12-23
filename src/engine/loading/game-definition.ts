import { isIntegerAtLeast, type InputReaderDefinition } from '@/engine'
import type { OutcomeResetFrames } from '@/engine/systems/game-modes/types'

export type EngineGameDefinition = {
  directionalInputKind?: string
  inputReader: InputReaderDefinition
  inputDelayFrames?: number
  inputHistoryLimit?: number
  inputRunHistoryLimit?: number
  outcomeResetFrames?: OutcomeResetFrames
  systems?: Record<string, unknown>
}

export type SessionDefinition<TFacing = unknown> = {
  engine: EngineGameDefinition
  players: { id: string; facing: TFacing }[]
  gameModeId?: string
  inputDelayFrames?: number
}

function assertFrameCount(value: number | undefined, name: string, minimum: number) {
  if (value !== undefined && !isIntegerAtLeast(value, minimum)) {
    throw new Error(`“${name}” must be an integer of at least ${minimum}, got “${value}”.`)
  }
}

export function validateSessionDefinition({ engine, players, inputDelayFrames }: SessionDefinition) {
  assertFrameCount(engine.inputDelayFrames, 'engine.inputDelayFrames', 0)
  assertFrameCount(inputDelayFrames, 'inputDelayFrames', 0)
  assertFrameCount(engine.inputHistoryLimit, 'engine.inputHistoryLimit', 1)
  assertFrameCount(engine.inputRunHistoryLimit, 'engine.inputRunHistoryLimit', 1)
  assertFrameCount(engine.outcomeResetFrames?.failure, 'engine.outcomeResetFrames.failure', 1)
  assertFrameCount(engine.outcomeResetFrames?.success, 'engine.outcomeResetFrames.success', 1)
  if (new Set(players.map(({ id }) => id)).size !== players.length) throw new Error('Player ids must be unique.')
}
