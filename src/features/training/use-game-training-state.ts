import type { Character, Game } from './types'
import { GAME_DATA_KIND } from './constants'
import type { PlaybackGenerationResult } from './playback-generation'
import { useGameTrainingConfigState, type GameTrainingConfigState } from './use-game-training-config-state'
import { useGeneratedPlayback } from './use-generated-playback'
import { usePlaybackSections } from './use-playback-sections'

type MissingGameTrainingState = { missing: typeof GAME_DATA_KIND[keyof typeof GAME_DATA_KIND] }
type PlaybackState = PlaybackGenerationResult
  & ReturnType<typeof usePlaybackSections>

export type GameTrainingState = GameTrainingConfigState & PlaybackState & {
  selectScheme: (schemeId: string) => void
}

export function useGameTrainingState(game: Game | undefined, characters: Character[] = []): GameTrainingState | MissingGameTrainingState | undefined {
  const configState = useGameTrainingConfigState(game, characters)
  const resolvedConfigState = configState && !('missing' in configState) ? configState : undefined
  const playbackSections = usePlaybackSections(game)
  const playbackState = useGeneratedPlayback(game, resolvedConfigState?.scheme, resolvedConfigState?.macros ?? {}, playbackSections.sections)

  if (!configState || !playbackState) return undefined
  if ('missing' in configState) return { missing: configState.missing }

  return {
    ...configState,
    ...playbackSections,
    ...playbackState,
    selectScheme: (schemeId: string) => {
      configState.setSchemeId(schemeId)
      playbackSections.clearSequenceSources()
    },
  }
}
