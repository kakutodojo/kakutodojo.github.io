import type { CommandDescription, DirectionDescription } from '@/engine'
import { NUMPAD_DIRECTION_BY_STEP } from '@/engine/implementations/2d/directions'
import { DIRECTION_PATTERN_KIND } from '@/engine/implementations/2d/sequence/command'
import { getHeldInput, getReleasedInput, SIMULTANEOUS_INPUT_SEPARATOR } from './eddieinput-grammar'
import { MOVE_INPUT_CHAIN_SEPARATOR } from './motion-notation.js'
import { MOVE_INPUT_TRIGGER, parseMoveInput, type MoveInputStep } from './move-input'
import type { NotationButtons, NotationProfile } from './notation-profiles'

const STAGE_SEPARATOR = ` ${MOVE_INPUT_CHAIN_SEPARATOR} `
export const BUTTON_CHOICE_SEPARATOR = '/'
const ALTERNATIVE_SEPARATOR = ` ${BUTTON_CHOICE_SEPARATOR} `

const TRIGGER_FORMATS: Readonly<Record<string, (input: string) => string>> = {
  [MOVE_INPUT_TRIGGER.HOLD]: getHeldInput,
  [MOVE_INPUT_TRIGGER.RELEASE]: getReleasedInput,
}

type StageDescription = CommandDescription['stages'][number]

type StageParts = {
  directions: { id: string; isHeld: boolean }[]
  buttons: { ids: string[]; trigger: string }[]
}

export type CommandNotation = {
  showsArrows: boolean
  drawsMotions: boolean
  formatDirections: (directions: StageParts['directions']) => string
  formatInput: (canonical: string, alternatives?: readonly string[]) => string
  formatStages: (description: CommandDescription) => string[]
  formatCommand: (description: CommandDescription) => string
  formatPart: (...inputs: readonly string[]) => string
}

function countCombinations(total: number, size: number): number {
  return Array.from({ length: size }).reduce<number>((count, _, index) => count * (total - index) / (index + 1), 1)
}

function nameButtonGroups(groups: readonly (readonly string[])[], aliases: NotationButtons['buttonAliases'] = {}): string[] {
  if (groups.length === 0) return []
  const tokens: string[] = []
  let rest = groups.map((group) => [...group])
  let groupCount = 1
  for (const [alias, buttons] of Object.entries(aliases)) {
    const choices = rest.map((group) => group.filter((button) => buttons.includes(button)))
    const count = choices[0]?.length ?? 0
    const isChoice = new Set(choices.map((choice) => choice.join(SIMULTANEOUS_INPUT_SEPARATOR))).size > 1
    const isFullChord = count > 1 && count === buttons.length
    if ((!isChoice && !isFullChord) || choices.some((choice) => choice.length !== count)) continue
    tokens.push(alias.repeat(count))
    groupCount *= countCombinations(buttons.length, count)
    rest = rest.map((group) => group.filter((button) => !buttons.includes(button)))
  }
  const [fixed = []] = rest
  const isShared = rest.every((group) => group.length === fixed.length && group.every((button) => fixed.includes(button)))
  if (isShared && groupCount === groups.length) return [...tokens, ...fixed]
  return [groups.map((group) => group.join(SIMULTANEOUS_INPUT_SEPARATOR)).join(BUTTON_CHOICE_SEPARATOR)]
}

function getDirectionParts({ steps, exampleSteps = [], alternatives }: DirectionDescription): StageParts['directions'] {
  if (alternatives?.[0]) return getDirectionParts(alternatives[0])
  if (!steps) return exampleSteps.map((step) => ({ id: NUMPAD_DIRECTION_BY_STEP.get(step) ?? step, isHeld: false }))
  return steps.map(({ accepts = [], region, minHoldFrames }) => {
    const step = region ?? accepts[0] ?? ''
    return { id: NUMPAD_DIRECTION_BY_STEP.get(step) ?? step, isHeld: minHoldFrames !== undefined }
  })
}

function getStageParts({ directions, buttons = [] }: StageDescription, aliases: NotationButtons['buttonAliases']): StageParts {
  return {
    directions: directions ? getDirectionParts(directions) : [],
    buttons: buttons.map(({ groups, trigger }) => ({ ids: nameButtonGroups(groups, aliases), trigger })),
  }
}

export function getStageOptions(stage: StageDescription, aliases: NotationButtons['buttonAliases']): StageParts[] {
  const alternatives = stage.directions?.alternatives
  return alternatives ? alternatives.map((directions) => getStageParts({ ...stage, directions }, aliases)) : [getStageParts(stage, aliases)]
}

export function splitButtonChoices(input: string): string[][] {
  return input.split(BUTTON_CHOICE_SEPARATOR).map((choice) => choice.split(SIMULTANEOUS_INPUT_SEPARATOR))
}

function formatButtons(ids: readonly string[], trigger: string): string {
  const chord = ids.join(SIMULTANEOUS_INPUT_SEPARATOR)
  return TRIGGER_FORMATS[trigger]?.(chord) ?? chord
}

export function createCommandNotation(profile: NotationProfile, buttons: NotationButtons): CommandNotation {
  const formatDigit = (digit: string) => profile.directions[digit] ?? digit
  const formatStep = (step: string) => {
    const digit = NUMPAD_DIRECTION_BY_STEP.get(step)
    return digit === undefined ? step : formatDigit(digit)
  }
  const joinStage = (directions: readonly string[], chords: readonly string[]) => [
    directions.join(profile.directionSeparator),
    chords.join(SIMULTANEOUS_INPUT_SEPARATOR),
  ].filter((part) => part.length > 0).join(profile.buttonSeparator)

  const formatParsedStage = ({ chargedDirection, directions, buttons: parsedButtons }: MoveInputStep) => joinStage([
    ...(chargedDirection === undefined ? [] : [getHeldInput(formatDigit(chargedDirection))]),
    ...directions.map((digit) => formatDigit(digit)),
  ], parsedButtons.map(({ ids, trigger }) => formatButtons(ids, trigger)))

  const formatDirections = (directions: StageParts['directions']) => (
    directions.map(({ id, isHeld }) => isHeld ? getHeldInput(formatDigit(id)) : formatDigit(id)).join(profile.directionSeparator)
  )
  const formatParts = ({ directions, buttons: parts }: StageParts) => joinStage(
    [formatDirections(directions)],
    parts.map(({ ids, trigger }) => formatButtons(ids, trigger)),
  )
  const formatStage = (stage: StageDescription) => formatParts(getStageParts(stage, buttons.buttonAliases))
  const formatInput = (canonical: string, alternatives: readonly string[] = []) => {
    const stages = parseMoveInput(canonical)
    const motionIndex = stages.findIndex(({ chargedDirection, directions }) => chargedDirection !== undefined || directions.length > 0)
    return stages.map((stage, index) => {
      const others = index === motionIndex ? alternatives.flatMap((motion) => parseMoveInput(motion)) : []
      return [stage, ...others.map((other) => ({ ...other, buttons: stage.buttons }))].map((option) => formatParsedStage(option)).join(ALTERNATIVE_SEPARATOR)
    }).join(STAGE_SEPARATOR)
  }

  return {
    showsArrows: profile.isScreenRelative === true,
    drawsMotions: profile.drawsMotions === true,
    formatDirections,
    formatInput,
    formatStages: ({ stages }) => stages.map((stage) => (
      getStageOptions(stage, buttons.buttonAliases).map((parts) => formatParts(parts)).join(ALTERNATIVE_SEPARATOR)
    )),
    formatCommand: ({ stages }) => {
      const texts = stages.map((stage) => formatStage(stage))
      const isTap = (index: number) => stages[index]?.buttons === undefined && stages[index]?.directions?.pattern === DIRECTION_PATTERN_KIND.TAP
      let command = texts[0] ?? ''
      let opensDoubleTap = isTap(0)
      for (const [previousIndex, text] of texts.slice(1).entries()) {
        const isSecondTap = opensDoubleTap && isTap(previousIndex + 1) && texts[previousIndex] === text
        command += `${isSecondTap ? profile.directionSeparator : STAGE_SEPARATOR}${text}`
        opensDoubleTap = !isSecondTap && isTap(previousIndex + 1)
      }
      return command
    },
    formatPart: (...inputs) => inputs
      .map((input) => NUMPAD_DIRECTION_BY_STEP.has(input) ? formatStep(input) : formatButtons([input], MOVE_INPUT_TRIGGER.PRESS))
      .join(SIMULTANEOUS_INPUT_SEPARATOR),
  }
}
