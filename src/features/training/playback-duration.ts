import type { I18n } from '@lingui/core'
import { DEFAULT_FRAMES_PER_SECOND, PLAYBACK_BLOCK_KIND } from './constants'
import { parseSchemeEddieinput } from './input-actions'
import { DURATION_UNIT_SEPARATOR, formatDecimal } from '@/i18n/format'
import type { InputScheme, InputSection, InputSequence, MixupBlock } from './types'

export type FrameRange = { min: number; max: number }

const SECONDS_DECIMAL_PLACES = 2
const DURATION_RANGE_SEPARATOR = '–'

// Editors and previews request durations for the same sources.
const MAX_CACHED_SOURCES = 1000
const sourceFramesCache = new WeakMap<InputScheme, WeakMap<Record<string, string>, Map<string, number | undefined>>>()

function getSourceFramesCache(scheme: InputScheme, macros: Record<string, string>) {
  let byMacros = sourceFramesCache.get(scheme)
  if (!byMacros) {
    byMacros = new WeakMap()
    sourceFramesCache.set(scheme, byMacros)
  }
  let bySource = byMacros.get(macros)
  if (!bySource) {
    bySource = new Map()
    byMacros.set(macros, bySource)
  }
  return bySource
}

function getOptionalSourceFrames(source: string, scheme: InputScheme, macros: Record<string, string>) {
  const cache = getSourceFramesCache(scheme, macros)
  if (cache.has(source)) return cache.get(source)
  let frames: number | undefined
  try {
    frames = parseSchemeEddieinput(source, scheme, macros).length
  } catch {
    frames = undefined
  }
  if (cache.size >= MAX_CACHED_SOURCES) cache.clear()
  cache.set(source, frames)
  return frames
}

export function getSequenceDurationRange(sequence: InputSequence, scheme: InputScheme, macros: Record<string, string>): FrameRange | undefined {
  const frames = getOptionalSourceFrames(sequence.source, scheme, macros)
  if (frames === undefined) return undefined
  const totalFrames = frames * sequence.loops
  return { min: totalFrames, max: totalFrames }
}

export function getMixupDurationRange(mixup: MixupBlock, scheme: InputScheme, macros: Record<string, string>): FrameRange | undefined {
  let min = Number.POSITIVE_INFINITY
  let max = Number.NEGATIVE_INFINITY

  for (const option of mixup.options) {
    const range = getSequenceDurationRange(option.sequence, scheme, macros)
    if (!range) return undefined
    min = Math.min(min, range.min)
    max = Math.max(max, range.max)
  }

  return Number.isFinite(min) && Number.isFinite(max) ? { min, max } : undefined
}

export function getSectionDurationRange(section: InputSection, scheme: InputScheme, macros: Record<string, string>): FrameRange | undefined {
  let iterationMin = 0
  let iterationMax = 0

  for (const block of section.blocks) {
    const range = block.kind === PLAYBACK_BLOCK_KIND.sequence
      ? getSequenceDurationRange(block.sequence, scheme, macros)
      : getMixupDurationRange(block, scheme, macros)
    if (!range) return undefined
    iterationMin += range.min
    iterationMax += range.max
  }

  return { min: iterationMin * section.loopCount, max: iterationMax * section.loopCount }
}

export function getPlaybackDurationRange(sections: InputSection[], scheme: InputScheme, macros: Record<string, string>): FrameRange | undefined {
  let min = 0
  let max = 0

  for (const section of sections) {
    const range = getSectionDurationRange(section, scheme, macros)
    if (!range) return undefined
    min += range.min
    max += range.max
  }

  return { min, max }
}

export function formatDurationRange({ min, max }: FrameRange, i18n: I18n, fps = DEFAULT_FRAMES_PER_SECOND) {
  const [shortest, longest] = [min, max].map((frames) => i18n.t('training.playback.seconds', { value: formatDecimal(i18n, frames / fps, SECONDS_DECIMAL_PLACES) }))
  return min === max
    ? `${min}F${DURATION_UNIT_SEPARATOR}${shortest}`
    : `${min}${DURATION_RANGE_SEPARATOR}${max}F${DURATION_UNIT_SEPARATOR}${shortest}${DURATION_RANGE_SEPARATOR}${longest}`
}
