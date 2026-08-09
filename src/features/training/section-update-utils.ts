import { DEFAULT_PLAYBACK_LOOP_COUNT, PLAYBACK_BLOCK_KIND } from './constants'
import type { InputSection, InputSequence, MixupBlock, PlaybackBlock } from './types'

const EMPTY_ID = 0
const INITIAL_ID = 1

export function getPlaybackBlockId(block: PlaybackBlock) {
  return block.kind === PLAYBACK_BLOCK_KIND.sequence ? block.sequence.id : block.id
}

export function getNextNumericId(ids: readonly number[]) {
  return Math.max(EMPTY_ID, ...ids) + INITIAL_ID
}

export function updateSection(sections: InputSection[], sectionId: number, update: (section: InputSection) => InputSection) {
  return sections.map((section) => section.id === sectionId ? update(section) : section)
}

export function getNextBlockId(blocks: PlaybackBlock[]) {
  return getNextNumericId(blocks.map((block) => getPlaybackBlockId(block)))
}

export function updateBlock(sections: InputSection[], sectionId: number, blockId: number, update: (block: PlaybackBlock) => PlaybackBlock) {
  return updateSection(sections, sectionId, (section) => ({ ...section, blocks: section.blocks.map((block) => getPlaybackBlockId(block) === blockId ? update(block) : block) }))
}

export function updateMixupOption(sections: InputSection[], sectionId: number, mixupId: number, optionId: number, update: (option: MixupBlock['options'][number]) => MixupBlock['options'][number]) {
  return updateBlock(sections, sectionId, mixupId, (block) => block.kind === PLAYBACK_BLOCK_KIND.mixup ? { ...block, options: block.options.map((option) => option.id === optionId ? update(option) : option) } : block)
}

export function clearSequenceSources(sections: InputSection[]) {
  return sections.map((section) => ({
    ...section,
    blocks: section.blocks.map((block) => block.kind === PLAYBACK_BLOCK_KIND.sequence
      ? { ...block, sequence: { ...block.sequence, source: '' } }
      : { ...block, options: block.options.map((option) => ({ ...option, sequence: { ...option.sequence, source: '' } })) }),
  }))
}

function mergeDescriptions(first: string, second: string) {
  return [first, second].filter(Boolean).join('\n')
}

export function moveSectionDescriptionToFirstBlock(section: InputSection): InputSection {
  if (!section.description) return section
  const [firstBlock, ...remainingBlocks] = section.blocks
  if (!firstBlock) return section

  const block = firstBlock.kind === PLAYBACK_BLOCK_KIND.sequence
    ? { ...firstBlock, sequence: { ...firstBlock.sequence, description: mergeDescriptions(section.description, firstBlock.sequence.description) } }
    : { ...firstBlock, description: mergeDescriptions(section.description, firstBlock.description) }
  return { ...section, description: '', blocks: [block, ...remainingBlocks] }
}

export function setSectionLoopCount(sections: InputSection[], sectionId: number, loopCount: number) {
  return updateSection(sections, sectionId, (section) => {
    const nextSection = loopCount === 1 && section.loopCount > 1 ? moveSectionDescriptionToFirstBlock(section) : section
    return {
      ...nextSection,
      loopCount,
      blocks: loopCount > 1
        ? nextSection.blocks.map((block) => block.kind === PLAYBACK_BLOCK_KIND.mixup
          ? { ...block, options: block.options.map((option) => ({ ...option, sequence: { ...option.sequence, loops: 1 } })) }
          : block)
        : nextSection.blocks,
    }
  })
}

export function updateSequence(sections: InputSection[], sectionId: number, sequenceId: number, update: (sequence: InputSequence) => InputSequence) {
  let loopCount = DEFAULT_PLAYBACK_LOOP_COUNT
  const nextSections = updateBlock(sections, sectionId, sequenceId, (block) => {
    if (block.kind !== PLAYBACK_BLOCK_KIND.sequence) return block
    const sequence = update(block.sequence)
    loopCount = sequence.loops
    return { ...block, sequence }
  })
  return loopCount > 1 ? updateSection(nextSections, sectionId, (section) => ({ ...section, loopCount: 1 })) : nextSections
}

export function updateMixupOptionSequence(sections: InputSection[], sectionId: number, mixupId: number, optionId: number, update: (sequence: InputSequence) => InputSequence) {
  let loopCount = DEFAULT_PLAYBACK_LOOP_COUNT
  const nextSections = updateMixupOption(sections, sectionId, mixupId, optionId, (option) => {
    const sequence = update(option.sequence)
    loopCount = sequence.loops
    return { ...option, sequence }
  })
  return loopCount > 1 ? updateSection(nextSections, sectionId, (section) => ({ ...section, loopCount: 1 })) : nextSections
}
