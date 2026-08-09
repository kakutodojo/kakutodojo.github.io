import { useGameTrainingConfigActions, type GameTrainingConfigActions } from './use-game-training-config-actions'
import { useDerivedGameTrainingConfig } from './use-derived-game-training-config'
import { useGameTrainingPreferences } from './use-game-training-preferences'
import type { MissingGameTrainingConfig, ResolvedGameTrainingConfig } from './game-training-config'
import type { Character, Game } from './types'

export type GameTrainingConfigState = ResolvedGameTrainingConfig & GameTrainingConfigActions

export function useGameTrainingConfigState(game: Game | undefined, gameCharacters: Character[]): GameTrainingConfigState | MissingGameTrainingConfig | undefined {
  const preferences = useGameTrainingPreferences()
  const config = useDerivedGameTrainingConfig(game, gameCharacters, preferences)
  const resolvedConfig = config && !('missing' in config) ? config : undefined
  const actions = useGameTrainingConfigActions(game, resolvedConfig)

  if (!config) return undefined
  if ('missing' in config) return { missing: config.missing }

  return { ...config, ...actions }
}
