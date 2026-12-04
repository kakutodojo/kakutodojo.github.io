import { DEFAULT_PLAYBACK_LOOP_COUNT, PLAYBACK_BLOCK_KIND } from './constants'
import { getGameConfigPath } from './game-scheme'
import { createSequence, getSectionConfig } from './playback'
import { validatePlayback } from './playback-validation'
import type { Game, InputScheme, InputSection } from './types'

export type PlaybackGenerationResult = {
  sections: InputSection[]
  generatedPlayback: string
  playbackError?: string
  playbackWarning?: string
}

export function getDefaultSections(): InputSection[] {
  return [{ id: 1, description: '', loopCount: DEFAULT_PLAYBACK_LOOP_COUNT, blocks: [{ kind: PLAYBACK_BLOCK_KIND.sequence, sequence: createSequence(1) }] }]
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
