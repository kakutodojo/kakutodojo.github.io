import { FIRST_PLAYBACK_ITEM_NUMBER, PLAYBACK_BLOCK_KIND } from './constants'
import { parseSchemeEddieinput } from './input-actions'
import type { InputScheme, InputSection } from './types'

export type PlaybackLocation = { section: number; block: number; option?: number }
export type PlaybackError = { location: PlaybackLocation; cause: unknown }
export type PlaybackWarning = { location: PlaybackLocation; unavailableAction: string }
type PlaybackValidation = { error?: PlaybackError; warning?: PlaybackWarning }

function* getPlaybackSequences(sections: InputSection[]) {
  for (const [sectionIndex, section] of sections.entries()) {
    for (const [blockIndex, block] of section.blocks.entries()) {
      const location: PlaybackLocation = { section: sectionIndex + FIRST_PLAYBACK_ITEM_NUMBER, block: blockIndex + FIRST_PLAYBACK_ITEM_NUMBER }
      if (block.kind === PLAYBACK_BLOCK_KIND.sequence) {
        yield { sequence: block.sequence, location }
        continue
      }
      for (const [optionIndex, option] of block.options.entries()) {
        yield { sequence: option.sequence, location: { ...location, option: optionIndex + FIRST_PLAYBACK_ITEM_NUMBER } }
      }
    }
  }
}

export function validatePlayback(sections: InputSection[], scheme: InputScheme, macros: Record<string, string>, unavailableActions: readonly string[] = []): PlaybackValidation {
  const result: PlaybackValidation = {}
  for (const { sequence, location } of getPlaybackSequences(sections)) {
    let actions: string[]
    try {
      actions = parseSchemeEddieinput(sequence.source, scheme, macros).flatMap((frame) => frame.actions)
    } catch (cause) {
      result.error ??= { location, cause }
      continue
    }
    const unavailableAction = actions.find((action) => unavailableActions.includes(action))
    if (unavailableAction !== undefined) result.warning ??= { location, unavailableAction }
  }
  return result
}
