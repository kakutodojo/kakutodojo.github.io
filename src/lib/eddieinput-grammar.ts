import { msg } from '@lingui/core/macro'
import { TranslatedError } from './translated-error'

export { SIMULTANEOUS_INPUT_SEPARATOR } from './eddieinput-config-generation.js'

export const INPUT_CHANGE_KIND = {
  tap: 'tap',
  hold: 'hold',
  release: 'release',
} as const

export type InputChange = {
  kind: typeof INPUT_CHANGE_KIND[keyof typeof INPUT_CHANGE_KIND]
  value: string
}

const HOLD_PATTERN = /^\[(.+)]$/
const RELEASE_PATTERN = /^](.+)\[$/
export const WAIT_PREFIX = 'W'
export const MIN_WAIT_FRAMES = 1
const WAIT_PATTERN = new RegExp(`^${WAIT_PREFIX}(\\d+)$`, 'i')

export function parseInputChange(value: string): InputChange {
  const holdMatch = value.match(HOLD_PATTERN)
  if (holdMatch) return { kind: INPUT_CHANGE_KIND.hold, value: holdMatch[1] ?? '' }

  const releaseMatch = value.match(RELEASE_PATTERN)
  if (releaseMatch) return { kind: INPUT_CHANGE_KIND.release, value: releaseMatch[1] ?? '' }

  return { kind: INPUT_CHANGE_KIND.tap, value }
}

export function getHeldInput(input: string) {
  return `[${input}]`
}

export function getReleasedInput(input: string) {
  return `]${input}[`
}

export function getInputChangeSource(change: InputChange) {
  if (change.kind === INPUT_CHANGE_KIND.hold) return getHeldInput(change.value)
  if (change.kind === INPUT_CHANGE_KIND.release) return getReleasedInput(change.value)

  return change.value
}

export function parseWait(value: string) {
  const waitMatch = value.match(WAIT_PATTERN)
  if (!waitMatch) return undefined

  const frames = Number(waitMatch[1])
  if (frames < MIN_WAIT_FRAMES) throw new TranslatedError(msg({ id: 'eddieinput.error.waitTooShort' }))

  return frames
}
