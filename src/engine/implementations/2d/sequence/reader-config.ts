import { isIntegerAtLeast } from '@/engine'
import type { ButtonPriority } from './button-priority'
import { MIN_TIMING_WINDOW_FRAMES } from './command'

export type SequenceReaderConfig = {
  simultaneousButtonWindow: number
  lateButtonFrames: number
  directionStepGapFrames: number
  buttonPriority?: ButtonPriority
}

function createOptionError(key: keyof SequenceReaderConfig): Error {
  return new Error(`Invalid sequence reader option “${key}”.`)
}

function readFrameCount(config: Record<string, unknown>, key: keyof SequenceReaderConfig): number {
  const value = config[key]
  if (!isIntegerAtLeast(value, MIN_TIMING_WINDOW_FRAMES)) throw createOptionError(key)
  return value
}

function readButtonPriority({ buttonPriority }: Record<string, unknown>): ButtonPriority | undefined {
  if (buttonPriority === undefined) return undefined
  const isGroup = (group: unknown): group is string[] => Array.isArray(group) && group.every((button) => typeof button === 'string')
  if (!Array.isArray(buttonPriority) || !buttonPriority.every((group) => isGroup(group))) throw createOptionError('buttonPriority')
  return buttonPriority
}

export function readSequenceReaderConfig(config: Record<string, unknown> = {}): SequenceReaderConfig {
  return {
    simultaneousButtonWindow: readFrameCount(config, 'simultaneousButtonWindow'),
    lateButtonFrames: readFrameCount(config, 'lateButtonFrames'),
    directionStepGapFrames: readFrameCount(config, 'directionStepGapFrames'),
    buttonPriority: readButtonPriority(config),
  }
}
