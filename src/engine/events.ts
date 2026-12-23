import type { RecognizedCommand } from './types'

export const ENGINE_EVENT_TYPE = {
  COMMAND: 'command',
  ATTEMPT_ENDED: 'attempt-ended',
} as const

// Augment this interface to add events.
export interface EngineEventMap {
  [ENGINE_EVENT_TYPE.COMMAND]: {
    type: typeof ENGINE_EVENT_TYPE.COMMAND
    tick: number
    playerId: string
    command: RecognizedCommand
  }
  [ENGINE_EVENT_TYPE.ATTEMPT_ENDED]: {
    type: typeof ENGINE_EVENT_TYPE.ATTEMPT_ENDED
    tick: number
    playerId: string
    success: boolean
    reason: string
  }
}

export type EngineEvent = EngineEventMap[keyof EngineEventMap]
