import { isIntegerAtLeast, isRecord, type InputReaderDefinition } from '@/engine'
import type { OutcomeResetDelay, OutcomeResetFrames } from '@/engine/systems/game-modes/types'

const MIN_OUTCOME_RESET_FRAMES = 1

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

function assertFrameCount(value: number, name: string, minimum: number) {
  if (!isIntegerAtLeast(value, minimum)) {
    throw new Error(`“${name}” must be an integer of at least ${minimum}, got “${String(value)}”.`)
  }
}

function assertOptionalFrameCount(value: number | undefined, name: string, minimum: number) {
  if (value !== undefined) assertFrameCount(value, name, minimum)
}

function assertResetDelay(value: OutcomeResetDelay | undefined, name: string) {
  if (value === undefined) return
  if (typeof value === 'number') {
    assertFrameCount(value, name, MIN_OUTCOME_RESET_FRAMES)
    return
  }
  if (!isRecord(value)) throw new Error(`“${name}” must be a frame count or a { min, max } range.`)
  assertFrameCount(value.min, `${name}.min`, MIN_OUTCOME_RESET_FRAMES)
  assertFrameCount(value.max, `${name}.max`, MIN_OUTCOME_RESET_FRAMES)
  if (value.min > value.max) throw new Error(`“${name}.min” (${value.min}) must be at most “${name}.max” (${value.max}).`)
}

export function validateSessionDefinition({ engine, players, inputDelayFrames }: SessionDefinition) {
  assertOptionalFrameCount(engine.inputDelayFrames, 'engine.inputDelayFrames', 0)
  assertOptionalFrameCount(inputDelayFrames, 'inputDelayFrames', 0)
  assertOptionalFrameCount(engine.inputHistoryLimit, 'engine.inputHistoryLimit', 1)
  assertOptionalFrameCount(engine.inputRunHistoryLimit, 'engine.inputRunHistoryLimit', 1)
  assertResetDelay(engine.outcomeResetFrames?.failure, 'engine.outcomeResetFrames.failure')
  assertResetDelay(engine.outcomeResetFrames?.success, 'engine.outcomeResetFrames.success')
  if (new Set(players.map(({ id }) => id)).size !== players.length) throw new Error('Player ids must be unique.')
}
