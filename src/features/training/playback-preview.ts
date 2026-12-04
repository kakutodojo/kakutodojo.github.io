import { MIN_MIXUP_OPTIONS, PERCENTAGE_SCALE, PLAYBACK_BLOCK_KIND, PREVIEW_LABEL_SEPARATOR } from './constants'
import type { InputSection, MixupBlock, MixupOption } from './types'

const FIRST_SECTION_NUMBER = 1
const FIRST_ITERATION = 1

export function getMixupSelectionKey(sectionId: number, mixupId: number, iterationIndex: number) {
  return `${sectionId}:${mixupId}:${iterationIndex}`
}

export type MixupSelections = Record<string, number>
export type PlaybackPreviewSegment = { source: string; mixupLabel?: string; title?: string }

export function getSelectedOption(sectionId: number, mixup: MixupBlock, selections: MixupSelections, iterationIndex: number): MixupOption {
  const option = mixup.options.find((item) => item.id === selections[getMixupSelectionKey(sectionId, mixup.id, iterationIndex)]) ?? mixup.options[0]
  if (!option) throw new Error('A mixup must contain at least one option.')
  return option
}

export function getMixupTotalWeight(mixup: MixupBlock) {
  return mixup.options.reduce((total, option) => total + option.weight, 0)
}

export function getOptionPercentage(weight: number, totalWeight: number) {
  return totalWeight > 0 ? Math.round((weight / totalWeight) * PERCENTAGE_SCALE) : 0
}

export function getOptionDescription(description: string, optionNumber: number) {
  return description || `Option ${optionNumber}`
}

export function getSequenceSource(source: string, loops: number) {
  return Array.from({ length: loops }, () => source).filter(Boolean).join('\n')
}

function getBlockSegment(section: InputSection, sectionIndex: number, block: InputSection['blocks'][number], blockIndex: number, selections: MixupSelections, iterationIndex: number): PlaybackPreviewSegment {
  const sectionLabel = `Section ${sectionIndex + FIRST_SECTION_NUMBER}`
  if (block.kind === PLAYBACK_BLOCK_KIND.sequence) return {
    source: getSequenceSource(block.sequence.source, block.sequence.loops),
    title: [sectionLabel, section.description, block.sequence.description].filter(Boolean).join(PREVIEW_LABEL_SEPARATOR),
  }
  const option = getSelectedOption(section.id, block, selections, iterationIndex)
  const mixupLabel = `Mixup ${blockIndex + 1}`
  const optionLabel = `Option ${option.id}`
  const iterationLabel = section.loopCount > FIRST_ITERATION ? `${PREVIEW_LABEL_SEPARATOR}Iteration ${iterationIndex + FIRST_ITERATION}` : ''
  return {
    source: getSequenceSource(option.sequence.source, option.sequence.loops),
    title: [sectionLabel, section.description, mixupLabel, block.description, optionLabel, option.sequence.description].filter(Boolean).join(PREVIEW_LABEL_SEPARATOR),
    mixupLabel: `${[sectionLabel, mixupLabel, optionLabel].join(PREVIEW_LABEL_SEPARATOR)}${iterationLabel}`,
  }
}

export function getPlaybackPreviewSegments(sections: InputSection[], selections: MixupSelections) {
  const segments = sections.flatMap((section, sectionIndex) => {
    const getIterationSource = (iterationIndex: number) => {
      return section.blocks.map((block, blockIndex) => getBlockSegment(section, sectionIndex, block, blockIndex, selections, iterationIndex)).filter((segment) => Boolean(segment.source))
    }
    return Array.from({ length: section.loopCount }, (_, iterationIndex) => getIterationSource(iterationIndex)).flat()
  })
  return segments
}

export function getPlaybackPreviewSource(sections: InputSection[], selections: MixupSelections) {
  return getPlaybackPreviewSegments(sections, selections).map((segment) => segment.source).join('\n')
}

export function getSelectedPathProbability(sections: InputSection[], selections: MixupSelections) {
  return sections.reduce((probability, section) => {
    const mixups = section.blocks.filter((block): block is MixupBlock => block.kind === PLAYBACK_BLOCK_KIND.mixup && block.options.length >= MIN_MIXUP_OPTIONS)
    return mixups.reduce((sectionProbability, mixup) => {
      const totalWeight = getMixupTotalWeight(mixup)
      return Array.from({ length: section.loopCount }, (_, iterationIndex) => iterationIndex).reduce((mixupProbability, iterationIndex) => {
        const selectedOption = getSelectedOption(section.id, mixup, selections, iterationIndex)
        return mixupProbability * (selectedOption.weight / totalWeight)
      }, sectionProbability)
    }, probability)
  }, 1)
}
