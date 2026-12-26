import { msg } from '@lingui/core/macro'
import { DEFAULT_MIXUP_WEIGHT, MIN_PLAYBACK_LOOP_COUNT, type PlaybackLine } from './playback-config-types'
import { TranslatedError, type ErrorText } from './translated-error'

export const FIRST_PLAYBACK_LINE_NUMBER = 1
export const PLAYBACK_COMMENT_PREFIX = '#'
const MIXUP_COMMENT_PERCENTAGE_PATTERN = /\s+\(\d+%\)$/

export const PLAYBACK_KEYWORD = {
  loop: 'loop',
  option: 'option',
  startMix: 'startmix',
  endMix: 'endmix',
  endLoop: 'endloop',
} as const

export function getLoopDeclaration(loops: number) {
  return `${PLAYBACK_KEYWORD.loop} ${loops}`
}

export function getOptionDeclaration(weight: number) {
  return `${PLAYBACK_KEYWORD.option} ${weight}`
}

const LOOP_PATTERN = new RegExp(`^${PLAYBACK_KEYWORD.loop}\\s+(\\d+)$`, 'i')
const OPTION_PATTERN = new RegExp(`^${PLAYBACK_KEYWORD.option}(?:\\s+(\\d+))?$`, 'i')

export function errorAt(line: PlaybackLine, text: ErrorText): never {
  throw new TranslatedError(text, line.number)
}

export function getPlaybackLines(source: string): PlaybackLine[] {
  return source
    .split(/\r?\n/)
    .map((text, index) => ({ number: index + FIRST_PLAYBACK_LINE_NUMBER, text: text.trim() }))
    .filter((line) => line.text.length > 0)
}

export function isComment(line: PlaybackLine | undefined) {
  return line?.text.startsWith(PLAYBACK_COMMENT_PREFIX) ?? false
}

export function getCommentDescription(line: PlaybackLine) {
  return line.text.slice(PLAYBACK_COMMENT_PREFIX.length).trim().replace(MIXUP_COMMENT_PERCENTAGE_PATTERN, '')
}

export function isLoop(line: PlaybackLine | undefined) {
  return LOOP_PATTERN.test(line?.text ?? '')
}

export function getLoopCount(line: PlaybackLine) {
  const match = line.text.match(LOOP_PATTERN)
  if (!match) errorAt(line, msg({ id: 'playbackConfig.error.missingLoopCount' }))

  const loops = Number(match[1])
  if (loops < MIN_PLAYBACK_LOOP_COUNT) errorAt(line, msg({ id: 'playbackConfig.error.invalidLoopCount' }))

  return loops
}

export function isOption(line: PlaybackLine | undefined) {
  return OPTION_PATTERN.test(line?.text ?? '')
}

export function getOptionWeight(line: PlaybackLine) {
  const match = line.text.match(OPTION_PATTERN)
  if (!match) errorAt(line, msg({ id: 'playbackConfig.error.missingOptionWeight' }))

  const [, weight] = match
  return Number(weight ?? DEFAULT_MIXUP_WEIGHT)
}

export function isControl(line: PlaybackLine) {
  return line.text === PLAYBACK_KEYWORD.startMix
    || line.text === PLAYBACK_KEYWORD.endMix
    || line.text === PLAYBACK_KEYWORD.endLoop
    || isLoop(line)
    || isOption(line)
}
