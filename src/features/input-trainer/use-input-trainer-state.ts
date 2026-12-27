import { useCallback, useMemo } from 'react'
import type { Character, PracticeGame } from '@/features/training/types'
import { createCommandNotation } from '@/lib/notation-format'
import { NOTATION_PROFILES } from '@/lib/notation-profiles'
import { useGeneratorStore } from '@/store/generator-store'
import { useInputTrainerStore, type TrainerSettings } from '@/store/input-trainer-store'
import type { InputTrainer, TrainerData } from './components/input-trainer-context'
import type { DrillSearch } from './drill-options'
import { getPracticeSchemes, getTrainerExercises } from './exercises'
import { resolveTrainerSettings } from './trainer-settings'

export type GameData = { game: PracticeGame; characters: readonly Character[] }

function useTrainerData({ game: loadedGame, characters }: GameData, searchedSchemeId: string | undefined): TrainerData | undefined {
  const game = useMemo(() => ({ ...loadedGame, inputSchemes: getPracticeSchemes(loadedGame) }), [loadedGame])
  const selectedSchemeId = useGeneratorStore((state) => state.schemeIds[game.id])
  const schemes = game.inputSchemes
  const scheme = schemes.find(({ id }) => id === searchedSchemeId) ?? schemes.find(({ id }) => id === selectedSchemeId) ?? schemes[0]
  const exercises = useMemo(() => scheme && getTrainerExercises(game, characters, scheme), [characters, game, scheme])
  return scheme && exercises && { game, exercises, scheme }
}

export function useInputTrainerState(shown: GameData, loaded: GameData, search: DrillSearch): Omit<InputTrainer, 'updateSearch' | 'gamepadAssignments'> | undefined {
  const data = useTrainerData(shown, search.scheme)
  const untranslated = useTrainerData(loaded, search.scheme)
  const { game } = shown
  const savedSettings = useInputTrainerStore((state) => state.settings[game.id])
  const settings = useMemo(() => resolveTrainerSettings(savedSettings, game), [game, savedSettings])
  const updateGameSettings = useInputTrainerStore((state) => state.updateSettings)
  const updateSettings = useCallback((update: TrainerSettings) => updateGameSettings(game.id, update), [game.id, updateGameSettings])
  const scheme = data?.scheme
  const { notationProfile } = settings
  const notation = useMemo(() => scheme && createCommandNotation(NOTATION_PROFILES[notationProfile], scheme), [notationProfile, scheme])
  return data && untranslated && notation && { ...data, untranslated, settings, updateSettings, notation, search }
}
