import { useMemo } from 'react'
import { deriveGameTrainingConfig } from './game-training-config'
import type { MissingGameTrainingConfig, ResolvedGameTrainingConfig, TrainingConfigPreferences } from './game-training-config'
import type { Character, Game } from './types'

export function useDerivedGameTrainingConfig(game: Game | undefined, gameCharacters: Character[], preferences: TrainingConfigPreferences): ResolvedGameTrainingConfig | MissingGameTrainingConfig | undefined {
  return useMemo(() => deriveGameTrainingConfig(game, gameCharacters, preferences), [game, gameCharacters, preferences])
}
