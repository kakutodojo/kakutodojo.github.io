import { createSequence } from './playback'
import { DEFAULT_MIXUP_WEIGHT, DEFAULT_PLAYBACK_LOOP_COUNT, PLAYBACK_BLOCK_KIND } from './constants'
import { clearSequenceSources, getNextBlockId, getNextNumericId, getPlaybackBlockId, setSectionLoopCount, updateBlock, updateMixupOption, updateMixupOptionSequence, updateSection, updateSequence } from './section-update-utils'
import type { InputSection, InputSequence } from './types'

const FIRST_OPTION_ID = 1
const SECOND_OPTION_ID = 2

export const PLAYBACK_EDITOR_ACTION = {
  addMixupOption: 'add-mixup-option',
  addSection: 'add-section',
  addSequence: 'add-sequence',
  clearSequenceSources: 'clear-sequence-sources',
  convertSequenceToMixup: 'convert-sequence-to-mixup',
  removeBlock: 'remove-block',
  removeMixup: 'remove-mixup',
  removeMixupOption: 'remove-mixup-option',
  removeSection: 'remove-section',
  setMixupDescription: 'set-mixup-description',
  setMixupOptionWeight: 'set-mixup-option-weight',
  setSectionDescription: 'set-section-description',
  setSectionLoopCount: 'set-section-loop-count',
  updateMixupOptionSequence: 'update-mixup-option-sequence',
  updateSequence: 'update-sequence',
} as const

export const PLAYBACK_EDITOR_ACTION_CREATORS = {
  addMixupOption: (sectionId: number, mixupId: number) => ({ type: PLAYBACK_EDITOR_ACTION.addMixupOption, sectionId, mixupId }),
  addSection: () => ({ type: PLAYBACK_EDITOR_ACTION.addSection }),
  addSequence: (sectionId: number) => ({ type: PLAYBACK_EDITOR_ACTION.addSequence, sectionId }),
  clearSequenceSources: () => ({ type: PLAYBACK_EDITOR_ACTION.clearSequenceSources }),
  convertSequenceToMixup: (sectionId: number, sequenceId: number) => ({ type: PLAYBACK_EDITOR_ACTION.convertSequenceToMixup, sectionId, sequenceId }),
  removeBlock: (sectionId: number, blockId: number) => ({ type: PLAYBACK_EDITOR_ACTION.removeBlock, sectionId, blockId }),
  removeMixup: (sectionId: number, mixupId: number) => ({ type: PLAYBACK_EDITOR_ACTION.removeMixup, sectionId, mixupId }),
  removeMixupOption: (sectionId: number, mixupId: number, optionId: number) => ({ type: PLAYBACK_EDITOR_ACTION.removeMixupOption, sectionId, mixupId, optionId }),
  removeSection: (sectionId: number) => ({ type: PLAYBACK_EDITOR_ACTION.removeSection, sectionId }),
  setMixupDescription: (sectionId: number, mixupId: number, description: string) => ({ type: PLAYBACK_EDITOR_ACTION.setMixupDescription, sectionId, mixupId, description }),
  setMixupOptionWeight: (sectionId: number, mixupId: number, optionId: number, weight: number) => ({ type: PLAYBACK_EDITOR_ACTION.setMixupOptionWeight, sectionId, mixupId, optionId, weight }),
  setSectionDescription: (sectionId: number, description: string) => ({ type: PLAYBACK_EDITOR_ACTION.setSectionDescription, sectionId, description }),
  setSectionLoopCount: (sectionId: number, loopCount: number) => ({ type: PLAYBACK_EDITOR_ACTION.setSectionLoopCount, sectionId, loopCount }),
  updateMixupOptionSequence: (sectionId: number, mixupId: number, optionId: number, update: (sequence: InputSequence) => InputSequence) => ({ type: PLAYBACK_EDITOR_ACTION.updateMixupOptionSequence, sectionId, mixupId, optionId, update }),
  updateSequence: (sectionId: number, sequenceId: number, update: (sequence: InputSequence) => InputSequence) => ({ type: PLAYBACK_EDITOR_ACTION.updateSequence, sectionId, sequenceId, update }),
} as const

export type PlaybackEditorAction = ReturnType<(typeof PLAYBACK_EDITOR_ACTION_CREATORS)[keyof typeof PLAYBACK_EDITOR_ACTION_CREATORS]>

export function reducePlaybackSections(sections: InputSection[], action: PlaybackEditorAction): InputSection[] {
  switch (action.type) {
    case PLAYBACK_EDITOR_ACTION.addSection:
      return [...sections, { id: getNextNumericId(sections.map((section) => section.id)), description: '', loopCount: DEFAULT_PLAYBACK_LOOP_COUNT, blocks: [{ kind: PLAYBACK_BLOCK_KIND.sequence, sequence: createSequence(1) }] }]
    case PLAYBACK_EDITOR_ACTION.addSequence:
      return updateSection(sections, action.sectionId, (section) => ({ ...section, blocks: [...section.blocks, { kind: PLAYBACK_BLOCK_KIND.sequence, sequence: createSequence(getNextBlockId(section.blocks)) }] }))
    case PLAYBACK_EDITOR_ACTION.clearSequenceSources:
      return clearSequenceSources(sections)
    case PLAYBACK_EDITOR_ACTION.convertSequenceToMixup:
      return updateSection(sections, action.sectionId, (section) => ({
        ...section,
        blocks: section.blocks.map((block) => block.kind === PLAYBACK_BLOCK_KIND.sequence && block.sequence.id === action.sequenceId
          ? { kind: PLAYBACK_BLOCK_KIND.mixup, id: action.sequenceId, description: '', options: [{ id: FIRST_OPTION_ID, weight: DEFAULT_MIXUP_WEIGHT, sequence: block.sequence }, { id: SECOND_OPTION_ID, weight: DEFAULT_MIXUP_WEIGHT, sequence: createSequence(SECOND_OPTION_ID) }] }
          : block),
      }))
    case PLAYBACK_EDITOR_ACTION.addMixupOption:
      return updateBlock(sections, action.sectionId, action.mixupId, (block) => {
        if (block.kind !== PLAYBACK_BLOCK_KIND.mixup) return block
        const optionId = getNextNumericId(block.options.map((option) => option.id))
        return { ...block, options: [...block.options, { id: optionId, weight: DEFAULT_MIXUP_WEIGHT, sequence: createSequence(optionId) }] }
      })
    case PLAYBACK_EDITOR_ACTION.removeBlock:
      return updateSection(sections, action.sectionId, (section) => ({ ...section, blocks: section.blocks.filter((block) => getPlaybackBlockId(block) !== action.blockId) }))
    case PLAYBACK_EDITOR_ACTION.removeMixup:
      return updateBlock(sections, action.sectionId, action.mixupId, (block) => (
        block.kind === PLAYBACK_BLOCK_KIND.mixup && block.options[0]
          ? { kind: PLAYBACK_BLOCK_KIND.sequence, sequence: block.options[0].sequence }
          : block
      ))
    case PLAYBACK_EDITOR_ACTION.removeMixupOption:
      return updateBlock(sections, action.sectionId, action.mixupId, (block) => {
        if (block.kind !== PLAYBACK_BLOCK_KIND.mixup) return block
        const options = block.options.filter((option) => option.id !== action.optionId)
        const [option] = options
        return option && options.length === 1 ? { kind: PLAYBACK_BLOCK_KIND.sequence, sequence: option.sequence } : { ...block, options }
      })
    case PLAYBACK_EDITOR_ACTION.removeSection:
      return sections.filter((section) => section.id !== action.sectionId)
    case PLAYBACK_EDITOR_ACTION.setMixupDescription:
      return updateBlock(sections, action.sectionId, action.mixupId, (block) => (
        block.kind === PLAYBACK_BLOCK_KIND.mixup ? { ...block, description: action.description } : block
      ))
    case PLAYBACK_EDITOR_ACTION.setMixupOptionWeight:
      return updateMixupOption(sections, action.sectionId, action.mixupId, action.optionId, (option) => ({ ...option, weight: action.weight }))
    case PLAYBACK_EDITOR_ACTION.setSectionDescription:
      return updateSection(sections, action.sectionId, (section) => ({ ...section, description: action.description }))
    case PLAYBACK_EDITOR_ACTION.setSectionLoopCount:
      return setSectionLoopCount(sections, action.sectionId, action.loopCount)
    case PLAYBACK_EDITOR_ACTION.updateMixupOptionSequence:
      return updateMixupOptionSequence(sections, action.sectionId, action.mixupId, action.optionId, action.update)
    case PLAYBACK_EDITOR_ACTION.updateSequence:
      return updateSequence(sections, action.sectionId, action.sequenceId, action.update)
  }
}
