import { NUMPAD_DIRECTION_STEPS } from '@/engine/implementations/2d/directions'
import { getHeldInput, INPUT_CHANGE_KIND, parseInputChange, SIMULTANEOUS_INPUT_SEPARATOR } from './eddieinput-grammar'
import { MOVE_INPUT_CHAIN_SEPARATOR } from './motion-notation.js'

export const MOVE_INPUT_TRIGGER = {
  PRESS: 'press',
  HOLD: INPUT_CHANGE_KIND.hold,
  RELEASE: INPUT_CHANGE_KIND.release,
} as const

export type MoveInputTrigger = typeof MOVE_INPUT_TRIGGER[keyof typeof MOVE_INPUT_TRIGGER]

export type MoveInputButtons = {
  ids: string[]
  trigger: MoveInputTrigger
}

export type MoveInputStep = {
  directions: string[]
  // Keep trigger order stable for equivalent inputs.
  buttons: MoveInputButtons[]
  chargedDirection?: string
}

const TRIGGER_BY_CHANGE = {
  [INPUT_CHANGE_KIND.tap]: MOVE_INPUT_TRIGGER.PRESS,
  [INPUT_CHANGE_KIND.hold]: MOVE_INPUT_TRIGGER.HOLD,
  [INPUT_CHANGE_KIND.release]: MOVE_INPUT_TRIGGER.RELEASE,
} as const

const CANONICAL_DIRECTION_IDS = [...NUMPAD_DIRECTION_STEPS.keys()]
const EMPTY_MOVE_INPUT_ERROR = 'Move inputs must not be empty.'

const CHARGE_PREFIX_PATTERN = /^\[([^\]]+)](.+)$/
const HELD_STAGE_PATTERN = /^\[([^[\]]+)]$/
const BUTTON_PART_PATTERN = /\[[^[\]]*]|][^[\]]*\[|[^[\]+]+|\+/g
const PADDED_SEPARATOR_PATTERN = /\s*\+\s*/g
const DIGITS_PATTERN = /^[0-9]+$/
const INVALID_BUTTON_PATTERN = /[0-9\s[\]]/

function parseDirections(value: string, directionIds: readonly string[]) {
  const candidates = [...directionIds].sort((first, second) => second.length - first.length)
  const directions: string[] = []
  let rest = value
  for (;;) {
    const direction = candidates.find((candidate) => rest.startsWith(candidate))
    if (direction === undefined) return { directions, rest }
    directions.push(direction)
    rest = rest.slice(direction.length)
  }
}

function parseButtonList(value: string, original: string): string[] {
  const buttons = value.split(SIMULTANEOUS_INPUT_SEPARATOR).map((button) => button.trim())
  if (buttons.some((button) => button.length === 0 || INVALID_BUTTON_PATTERN.test(button))) {
    throw new Error(`Invalid move input “${original}”.`)
  }
  return buttons
}

function splitButtonParts(value: string, original: string): string[] {
  const compact = value.replaceAll(PADDED_SEPARATOR_PATTERN, SIMULTANEOUS_INPUT_SEPARATOR)
  const parts = compact.match(BUTTON_PART_PATTERN)?.filter((token) => token !== SIMULTANEOUS_INPUT_SEPARATOR) ?? []
  if (parts.join(SIMULTANEOUS_INPUT_SEPARATOR) !== compact) throw new Error(`Invalid move input “${original}”.`)
  return parts
}

function parseButtons(value: string, original: string): MoveInputButtons[] {
  if (value.length === 0) return []
  const parts = splitButtonParts(value, original).map((part) => {
    const change = parseInputChange(part)
    return { trigger: TRIGGER_BY_CHANGE[change.kind], ids: parseButtonList(change.value, original) }
  })
  return Object.values(MOVE_INPUT_TRIGGER).flatMap((trigger) => {
    const ids = parts.filter((part) => part.trigger === trigger).flatMap((part) => part.ids)
    return ids.length > 0 ? [{ ids, trigger }] : []
  })
}

function parseStageBody(stageInput: string, directionIds: readonly string[], original: string): MoveInputStep {
  // A held stage may include its motion: [214LP].
  const heldStage = stageInput.match(HELD_STAGE_PATTERN)?.[1]
  const { directions, rest } = parseDirections(heldStage ?? stageInput, directionIds)
  if (heldStage !== undefined && rest.length === 0) throw new Error(`Held move input “${original}” must include a button.`)
  return { directions, buttons: parseButtons(heldStage === undefined ? rest : getHeldInput(rest), original) }
}

function parseStage(value: string, directionIds: readonly string[]): MoveInputStep {
  const original = value.trim()
  if (original.length === 0) throw new Error(EMPTY_MOVE_INPUT_ERROR)

  let chargedDirection: string | undefined
  let stageInput = original
  const chargeMatch = original.match(CHARGE_PREFIX_PATTERN)
  if (chargeMatch) {
    const [, chargeToken = '', rest = ''] = chargeMatch
    if (directionIds.includes(chargeToken)) {
      chargedDirection = chargeToken
      stageInput = rest
    } else if (DIGITS_PATTERN.test(chargeToken)) {
      throw new Error(`Invalid charge direction “${chargeToken}”.`)
    }
  }

  const body = parseStageBody(stageInput, directionIds, original)
  return chargedDirection === undefined ? body : { ...body, chargedDirection }
}

export function parseMoveInput(
  input: string,
  directionIds: readonly string[] = CANONICAL_DIRECTION_IDS,
): MoveInputStep[] {
  return input.split(MOVE_INPUT_CHAIN_SEPARATOR).map((stage) => parseStage(stage, directionIds))
}
