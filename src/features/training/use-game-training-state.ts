import type { Character, Game, InputSection } from './types'
import { GAME_DATA_KIND } from './constants'
import { getDefaultSections } from './playback-generation'
import { useGameTrainingConfigState, type GameTrainingConfigState } from './use-game-training-config-state'
import { usePlaybackSections } from './use-playback-sections'

type MissingGameTrainingState = { missing: typeof GAME_DATA_KIND[keyof typeof GAME_DATA_KIND] }
type PlaybackState = Omit<ReturnType<typeof usePlaybackSections>, 'sections'> & { sections: InputSection[] }

export type GameTrainingState = GameTrainingConfigState & PlaybackState & {
  selectScheme: (schemeId: string) => void
}

export function useGameTrainingState(game: Game | undefined, characters: Character[] = []): GameTrainingState | MissingGameTrainingState | undefined {
  const configState = useGameTrainingConfigState(game, characters)
  const playbackSections = usePlaybackSections(game)
  const sections = playbackSections.sections ?? getDefaultSections()

  if (!configState) return undefined
  if ('missing' in configState) return { missing: configState.missing }

  return {
    ...configState,
    ...playbackSections,
    sections,
    selectScheme: (schemeId: string) => {
      configState.setSchemeId(schemeId)
      playbackSections.clearSequenceSources()
    },
  }
}
