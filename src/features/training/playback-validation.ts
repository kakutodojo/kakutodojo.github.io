import { PLAYBACK_BLOCK_KIND } from './constants'
import { getParseErrorMessage, parseSchemeEddieinput } from './input-actions'
import type { InputScheme, InputSection } from './types'

export type PlaybackValidation = { error?: string; warning?: string }

function* getPlaybackSequences(sections: InputSection[]) {
  for (const [sectionIndex, section] of sections.entries()) {
    for (const [blockIndex, block] of section.blocks.entries()) {
      if (block.kind === PLAYBACK_BLOCK_KIND.sequence) {
        yield { sequence: block.sequence, location: `Section ${sectionIndex + 1}, sequence ${blockIndex + 1}` }
        continue
      }
      for (const [optionIndex, option] of block.options.entries()) {
        yield { sequence: option.sequence, location: `Section ${sectionIndex + 1}, mixup ${blockIndex + 1}, option ${optionIndex + 1}` }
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
    } catch (error) {
      result.error ??= `${location}: ${getParseErrorMessage(error)}`
      continue
    }
    const unavailableAction = actions.find((action) => unavailableActions.includes(action))
    if (unavailableAction !== undefined) {
      result.warning ??= `${location}: ${unavailableAction} is not bound in the current settings, so the downloaded config cannot perform it.`
    }
  }
  return result
}
