import { msg } from '@lingui/core/macro'
import { parsePlaybackConfig } from '@/lib/playback-config'
import { TranslatedError } from '@/lib/translated-error'
import { DEFAULT_IMPORTED_SEQUENCE_DESCRIPTION } from '@/lib/playback-config-types'
import type { ImportedPlaybackBlock, ImportedSection, ImportedSequence } from '@/lib/playback-config-types'
import { PLAYBACK_BLOCK_KIND, PLAYBACK_BLOCK_NUMBER_SEPARATOR } from './constants'
import { getDefaultSections } from './playback-generation'
import type { InputSection, PlaybackBlock } from './types'

const FIRST_ID = 1

function normalizePath(path: string) {
  return path.replaceAll('\\', '/')
}

function getId(index: number) {
  return index + FIRST_ID
}

function getSequenceLabel(sectionIndex: number, blockIndex: number, optionIndex?: number) {
  const indices = optionIndex === undefined ? [sectionIndex, blockIndex] : [sectionIndex, blockIndex, optionIndex]
  return indices.map((index) => getId(index)).join(PLAYBACK_BLOCK_NUMBER_SEPARATOR)
}

function getImportedDescription(description: string, label: string) {
  return description === DEFAULT_IMPORTED_SEQUENCE_DESCRIPTION ? label : description
}

function toInputSequence(sequence: ImportedSequence, id: number, label: string) {
  return {
    id,
    description: getImportedDescription(sequence.description, label),
    source: sequence.source,
    loops: sequence.loops,
  }
}

function toPlaybackBlock(block: ImportedPlaybackBlock, sectionIndex: number, blockIndex: number): PlaybackBlock {
  const blockId = getId(blockIndex)
  if (block.kind === PLAYBACK_BLOCK_KIND.sequence) {
    return {
      kind: PLAYBACK_BLOCK_KIND.sequence,
      sequence: toInputSequence(block.sequence, blockId, getSequenceLabel(sectionIndex, blockIndex)),
    }
  }

  return {
    kind: PLAYBACK_BLOCK_KIND.mixup,
    id: blockId,
    description: block.description,
    options: block.options.map((option, optionIndex) => ({
      id: getId(optionIndex),
      weight: option.weight,
      sequence: toInputSequence(option.sequence, getId(optionIndex), getSequenceLabel(sectionIndex, blockIndex, optionIndex)),
    })),
  }
}

function toInputSection(section: ImportedSection, sectionIndex: number): InputSection {
  return {
    id: getId(sectionIndex),
    description: section.description,
    loopCount: section.loops,
    blocks: section.blocks.map((block, blockIndex) => toPlaybackBlock(block, sectionIndex, blockIndex)),
  }
}

export async function readPlaybackFile(file: Pick<File, 'text'>): Promise<string> {
  try {
    return await file.text()
  } catch {
    throw new TranslatedError(msg({ id: 'training.playback.unreadableFile' }))
  }
}

export function importPlayback(source: string, configPath: string): InputSection[] {
  const playback = parsePlaybackConfig(source)
  if (normalizePath(playback.configPath) !== normalizePath(configPath)) {
    throw new TranslatedError((i18n) => i18n.t('training.playback.wrongConfigPath', { path: configPath }))
  }

  const sections = playback.sections.map((section, sectionIndex) => toInputSection(section, sectionIndex))

  return sections.length > 0 ? sections : getDefaultSections()
}
