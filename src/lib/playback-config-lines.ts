import type { PlaybackLine } from './playback-config-types'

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

export function errorAt(line: PlaybackLine, message: string): never {
  throw new Error(`Line ${line.number}: ${message}`)
}

export function getPlaybackLines(source: string): PlaybackLine[] {
  return source
    .split(/\r?\n/)
    .map((text, index) => ({ number: index + 1, text: text.trim() }))
    .filter((line) => line.text.length > 0)
}

export function isComment(line: PlaybackLine | undefined) {
  return line?.text.startsWith('#') ?? false
}

export function getCommentDescription(line: PlaybackLine) {
  return line.text.slice(1).trim().replace(/\s+\(\d+%\)$/, '')
}

export function isLoop(line: PlaybackLine | undefined) {
  return LOOP_PATTERN.test(line?.text ?? '')
}

export function getLoopCount(line: PlaybackLine) {
  const match = line.text.match(LOOP_PATTERN)
  if (!match) errorAt(line, 'Expected a loop count.')

  const loops = Number(match[1])
  if (loops < 1) errorAt(line, 'Loop counts must be positive integers.')

  return loops
}

export function isOption(line: PlaybackLine | undefined) {
  return OPTION_PATTERN.test(line?.text ?? '')
}

export function getOptionWeight(line: PlaybackLine) {
  const match = line.text.match(OPTION_PATTERN)
  if (!match) errorAt(line, 'Expected an option weight.')

  return Number(match[1] ?? 1)
}

export function isControl(line: PlaybackLine) {
  return line.text === PLAYBACK_KEYWORD.startMix
    || line.text === PLAYBACK_KEYWORD.endMix
    || line.text === PLAYBACK_KEYWORD.endLoop
    || isLoop(line)
    || isOption(line)
}
