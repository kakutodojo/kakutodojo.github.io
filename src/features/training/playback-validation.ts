import { parseEddieinput } from '../../lib/eddieinput'
import { PLAYBACK_BLOCK_KIND } from './constants'
import { getAvailableEddieinputActions } from './input-actions'
import type { InputScheme, InputSection } from './types'

export function getPlaybackValidationError(sections: InputSection[], scheme: InputScheme, macros: Record<string, string>) {
  for (const [sectionIndex, section] of sections.entries()) {
    for (const [blockIndex, block] of section.blocks.entries()) {
      const sequences = block.kind === PLAYBACK_BLOCK_KIND.sequence ? [block.sequence] : block.options.map((option) => option.sequence)
      for (const [sequenceIndex, sequence] of sequences.entries()) {
        try {
          parseEddieinput(sequence.source, getAvailableEddieinputActions(scheme), macros, scheme.directionNotation)
        } catch (error) {
          const message = error instanceof Error ? error.message : 'The input could not be parsed.'
          const location = block.kind === PLAYBACK_BLOCK_KIND.sequence ? `sequence ${blockIndex + 1}` : `mixup ${blockIndex + 1}, option ${sequenceIndex + 1}`
          return `Section ${sectionIndex + 1}, ${location}: ${message}`
        }
      }
    }
  }

  return undefined
}
