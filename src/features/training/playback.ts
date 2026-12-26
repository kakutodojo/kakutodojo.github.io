import { getLoopDeclaration, getOptionDeclaration, PLAYBACK_COMMENT_PREFIX, PLAYBACK_KEYWORD } from '@/lib/playback-config-lines'
import { DEFAULT_PLAYBACK_LOOP_COUNT, PLAYBACK_BLOCK_KIND } from './constants'
import type { InputSection, InputSequence, MixupBlock } from './types'

const LOOP_CONTENT_INDENTATION = 2
const MIXUP_CONTENT_INDENTATION = 4

export function createSequence(id: number): InputSequence {
  return { id, description: '', source: '', loops: DEFAULT_PLAYBACK_LOOP_COUNT }
}

function indent(value: string, spaces: number) {
  const prefix = ' '.repeat(spaces)
  return value.split('\n').map((line) => `${prefix}${line}`).join('\n')
}

export function getLoopConfig(content: string, loops: number) {
  return loops > DEFAULT_PLAYBACK_LOOP_COUNT ? `${getLoopDeclaration(loops)}\n${indent(content, LOOP_CONTENT_INDENTATION)}\n${PLAYBACK_KEYWORD.endLoop}` : content
}

function getCommentLines(description: string, prefix = '') {
  const lines = description.split('\n').map((line) => line.trim()).filter(Boolean)
  return lines.map((line) => `${prefix}${PLAYBACK_COMMENT_PREFIX} ${line}`)
}

export function prependDescription(content: string, description: string) {
  const comments = getCommentLines(description)
  return comments.length > 0 ? `${comments.join('\n')}\n${content}` : content
}

export function getMixupConfig(mixup: MixupBlock) {
  const { options } = mixup
  const getSequenceContent = (sequence: InputSequence) => getLoopConfig(sequence.source, sequence.loops)

  const content = [PLAYBACK_KEYWORD.startMix, ...options.flatMap((option) => [
    ...getCommentLines(option.sequence.description, '  '),
    `  ${getOptionDeclaration(option.weight)}`,
    indent(getSequenceContent(option.sequence), MIXUP_CONTENT_INDENTATION),
  ]), PLAYBACK_KEYWORD.endMix].join('\n')
  return prependDescription(content, mixup.description)
}

export function getSectionConfig(section: InputSection) {
  const content = section.blocks
    .map((block) => block.kind === PLAYBACK_BLOCK_KIND.sequence
      ? prependDescription(getLoopConfig(block.sequence.source, block.sequence.loops), block.sequence.description)
      : getMixupConfig(block))
    .filter(Boolean)
    .join('\n')
  const config = getLoopConfig(content, section.loopCount)
  return section.loopCount > DEFAULT_PLAYBACK_LOOP_COUNT ? prependDescription(config, section.description) : config
}
