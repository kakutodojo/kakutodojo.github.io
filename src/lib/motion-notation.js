export const MOTION_STEP_SEPARATOR = ' '
export const MOTION_STEPS_PATTERN = new RegExp(`^[1-9]+(?:${MOTION_STEP_SEPARATOR}[1-9]+)*$`)
export const MOTION_PATTERN = /^(?!5+$)(?:\[[1-46-9]\])?[1-9]+$/

export const MOVE_INPUT_CHAIN_SEPARATOR = '>'
export const DOUBLE_TAP_COUNT = 2
const NAMES = '[A-Za-z]+(?:\\s*\\+\\s*[A-Za-z]+)*'
const BUTTONS = `(?:[A-Za-z]+|\\[${NAMES}\\]|\\]${NAMES}\\[)`
const CHORD = `${BUTTONS}(?:\\s*\\+\\s*${BUTTONS})*`
const STAGE_PATTERN = new RegExp(`^(?:(?:\\[[1-46-9]\\])?[1-9]+(?:${CHORD})?|${CHORD}|\\[[1-9]+${NAMES}\\])$`)
const NEUTRAL_STAGE_PATTERN = /^5+$/
export const DOUBLE_TAP_PATTERN = /^([1-46-9])\1$/

export function findRepeatedButton(input) {
  for (const stage of input.split(MOVE_INPUT_CHAIN_SEPARATOR)) {
    const buttons = stage.match(/[A-Za-z]+/g) ?? []
    const repeated = buttons.find((button, index) => buttons.indexOf(button) !== index)
    if (repeated !== undefined) return repeated
  }
  return undefined
}

// Data generation needs a parser that runs in plain Node.
export function countMoveInputStages(input) {
  const stages = input.split(MOVE_INPUT_CHAIN_SEPARATOR).map((stage) => stage.trim())
  if (stages.some((stage) => !STAGE_PATTERN.test(stage) || NEUTRAL_STAGE_PATTERN.test(stage))) return undefined
  return stages.reduce((count, stage) => count + (DOUBLE_TAP_PATTERN.test(stage) ? DOUBLE_TAP_COUNT : 1), 0)
}
