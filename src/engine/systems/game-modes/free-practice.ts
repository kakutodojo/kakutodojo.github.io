import type { PlayerState } from '@/engine'
import { createAttemptProgress } from './attempt-lifecycle'
import type { GameModeDefinition, GameModeImplementation } from './types'

export const FREE_PRACTICE_GAME_MODE_KIND = 'free-practice'

export const FREE_PRACTICE_GAME_MODE: GameModeDefinition = {
  id: FREE_PRACTICE_GAME_MODE_KIND,
  kind: FREE_PRACTICE_GAME_MODE_KIND,
  name: 'Free practice',
  description: 'Practice inputs at your own pace.',
}

export function createFreePracticeGameMode<TPlayer extends PlayerState<unknown> = PlayerState>(): GameModeImplementation<GameModeDefinition, TPlayer> {
  return {
    setup: ({ gameMode, startTick }) => createAttemptProgress(gameMode.description, startTick),
    evaluate: (_state, progress) => progress,
  }
}
