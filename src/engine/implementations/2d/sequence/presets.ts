import { isIntegerAtLeast } from '@/engine'
import type { ButtonPriority } from './button-priority'

export const SEQUENCE_READER_PRESET = {
  STRICT: 'strict',
  STANDARD: 'standard',
  LENIENT: 'lenient',
} as const

export type SequenceReaderPreset = typeof SEQUENCE_READER_PRESET[keyof typeof SEQUENCE_READER_PRESET]

export type SequenceReaderConfig = {
  preset?: SequenceReaderPreset
  simultaneousButtonWindow: number
  earlyButtonFrames: number
  lateButtonFrames: number
  skippedDiagonals: boolean
  negativeEdgeOnPress: boolean
  directionStepGapFrames: number
  buttonPriority?: ButtonPriority
}

const STRICT_SIMULTANEOUS_WINDOW = 1
const STANDARD_SIMULTANEOUS_WINDOW = 2
const LENIENT_SIMULTANEOUS_WINDOW = 3
const STRICT_EARLY_BUTTON = 0
const STANDARD_EARLY_BUTTON = 2
const LENIENT_EARLY_BUTTON = 4
const STRICT_LATE_BUTTON = 2
const STANDARD_LATE_BUTTON = 3
const LENIENT_LATE_BUTTON = 5
const STRICT_STEP_GAP = 5
const STANDARD_STEP_GAP = 8
const LENIENT_STEP_GAP = 12

export const SEQUENCE_READER_PRESETS: Record<SequenceReaderPreset, SequenceReaderConfig> = {
  [SEQUENCE_READER_PRESET.STRICT]: {
    preset: SEQUENCE_READER_PRESET.STRICT,
    simultaneousButtonWindow: STRICT_SIMULTANEOUS_WINDOW,
    earlyButtonFrames: STRICT_EARLY_BUTTON,
    lateButtonFrames: STRICT_LATE_BUTTON,
    skippedDiagonals: false,
    negativeEdgeOnPress: false,
    directionStepGapFrames: STRICT_STEP_GAP,
  },
  [SEQUENCE_READER_PRESET.STANDARD]: {
    preset: SEQUENCE_READER_PRESET.STANDARD,
    simultaneousButtonWindow: STANDARD_SIMULTANEOUS_WINDOW,
    earlyButtonFrames: STANDARD_EARLY_BUTTON,
    lateButtonFrames: STANDARD_LATE_BUTTON,
    skippedDiagonals: true,
    negativeEdgeOnPress: false,
    directionStepGapFrames: STANDARD_STEP_GAP,
  },
  [SEQUENCE_READER_PRESET.LENIENT]: {
    preset: SEQUENCE_READER_PRESET.LENIENT,
    simultaneousButtonWindow: LENIENT_SIMULTANEOUS_WINDOW,
    earlyButtonFrames: LENIENT_EARLY_BUTTON,
    lateButtonFrames: LENIENT_LATE_BUTTON,
    skippedDiagonals: true,
    negativeEdgeOnPress: true,
    directionStepGapFrames: LENIENT_STEP_GAP,
  },
}

export const DEFAULT_SEQUENCE_READER_PRESET = SEQUENCE_READER_PRESET.STANDARD

export function isSequenceReaderPreset(value: unknown): value is SequenceReaderPreset {
  return value === SEQUENCE_READER_PRESET.STRICT
    || value === SEQUENCE_READER_PRESET.STANDARD
    || value === SEQUENCE_READER_PRESET.LENIENT
}

export function getSequenceReaderPreset(preset: SequenceReaderPreset): SequenceReaderConfig {
  return { ...SEQUENCE_READER_PRESETS[preset] }
}

function readFrameCount(config: Record<string, unknown>, key: string, fallback: number): number {
  const value = config[key]
  if (value === undefined) return fallback
  if (!isIntegerAtLeast(value, 0)) {
    throw new Error(`Invalid sequence reader option “${key}”.`)
  }
  return value
}

function readBoolean(config: Record<string, unknown>, key: string, fallback: boolean): boolean {
  const value = config[key]
  if (value === undefined) return fallback
  if (typeof value !== 'boolean') throw new Error(`Invalid sequence reader option “${key}”.`)
  return value
}

function readButtonPriority(config: Record<string, unknown>, fallback: ButtonPriority | undefined): ButtonPriority | undefined {
  const { buttonPriority } = config
  if (buttonPriority === undefined) return fallback
  const isGroup = (group: unknown): group is string[] => Array.isArray(group) && group.every((button) => typeof button === 'string')
  if (!Array.isArray(buttonPriority) || !buttonPriority.every((group) => isGroup(group))) {
    throw new Error('Invalid sequence reader option “buttonPriority”.')
  }
  return buttonPriority
}

function applySequenceReaderConfig(
  base: SequenceReaderConfig,
  source: Record<string, unknown>,
): SequenceReaderConfig {
  return {
    preset: base.preset,
    simultaneousButtonWindow: readFrameCount(source, 'simultaneousButtonWindow', base.simultaneousButtonWindow),
    earlyButtonFrames: readFrameCount(source, 'earlyButtonFrames', base.earlyButtonFrames),
    lateButtonFrames: readFrameCount(source, 'lateButtonFrames', base.lateButtonFrames),
    skippedDiagonals: readBoolean(source, 'skippedDiagonals', base.skippedDiagonals),
    negativeEdgeOnPress: readBoolean(source, 'negativeEdgeOnPress', base.negativeEdgeOnPress),
    directionStepGapFrames: readFrameCount(source, 'directionStepGapFrames', base.directionStepGapFrames),
    buttonPriority: readButtonPriority(source, base.buttonPriority),
  }
}

export function resolveSequenceReaderConfig(
  ...sources: readonly (Record<string, unknown> | undefined)[]
): SequenceReaderConfig {
  let config = getSequenceReaderPreset(DEFAULT_SEQUENCE_READER_PRESET)
  for (const source of sources) {
    if (!source) continue
    const requestedPreset = source.preset
    if (requestedPreset !== undefined) {
      if (!isSequenceReaderPreset(requestedPreset)) {
        throw new Error(`Unknown sequence reader preset “${String(requestedPreset)}”.`)
      }
      config = getSequenceReaderPreset(requestedPreset)
    }
    config = applySequenceReaderConfig(config, source)
  }
  return config
}
