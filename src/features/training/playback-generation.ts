import { DEFAULT_PLAYBACK_LOOP_COUNT, PLAYBACK_BLOCK_KIND } from './constants'
import { getGameConfigPath } from './game-scheme'
import { createSequence, getSectionConfig } from './playback'
import { validatePlayback, type PlaybackError, type PlaybackWarning } from './playback-validation'
import type { Game, InputScheme, InputSection } from './types'

type PlaybackGenerationResult = {
  sections: InputSection[]
  generatedPlayback: string
  playbackError?: PlaybackError
  playbackWarning?: PlaybackWarning
}

const INITIAL_PLAYBACK_ID = 1

export function getDefaultSections(): InputSection[] {
  return [{ id: INITIAL_PLAYBACK_ID, description: '', loopCount: DEFAULT_PLAYBACK_LOOP_COUNT, blocks: [{ kind: PLAYBACK_BLOCK_KIND.sequence, sequence: createSequence(INITIAL_PLAYBACK_ID) }] }]
}

export function generatePlayback(game: Game, scheme: InputScheme, macros: Record<string, string>, sections = getDefaultSections(), unavailableActions: readonly string[] = []): PlaybackGenerationResult {
  const configPath = getGameConfigPath(game.id, scheme.id)
  const generatedPlayback = [
    configPath,
    ...sections.map((section) => getSectionConfig(section)),
  ].join('\n\n')

  const { error, warning } = validatePlayback(sections, scheme, macros, unavailableActions)

  return {
    sections,
    generatedPlayback,
    playbackError: error,
    playbackWarning: warning,
  }
}
