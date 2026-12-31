import { DIRECTION_PATTERN_KIND, type DirectionPattern, type DirectionPatternMap, type DirectionStepMatch, type SequenceCommand } from '@/engine/implementations/2d/sequence/command'
import { parseMoveInput } from './move-input'
import { getMotionKey, getMotionRule, getRuleRotation, getStageOption, getStepForDigit, moveInputToCommand, type MotionRule, type MoveInputCommandOptions } from './move-input-to-command'
import { MOTION_STEP_SEPARATOR } from './motion-notation.js'

type Motions = MoveInputCommandOptions['motions']
type SequencePattern = DirectionPatternMap[typeof DIRECTION_PATTERN_KIND.SEQUENCE]

function findWrittenMotion(input: string, motions: Motions, buttonAliases?: MoveInputCommandOptions['buttonAliases']): { written: string; rule: MotionRule; stageIndex: number } | undefined {
  const stages = parseMoveInput(input)
  const stageIndex = stages.findIndex(({ directions }) => directions.length > 0)
  const stage = stages[stageIndex]
  return stage && { written: getMotionKey(stage), rule: getMotionRule(stage, { motions, buttonAliases }), stageIndex }
}

export function getInputChoices(input: string, motions: Motions, buttonAliases?: MoveInputCommandOptions['buttonAliases']): readonly string[] {
  return findWrittenMotion(input, motions, buttonAliases)?.rule.choices ?? []
}

export function writeInputChoice(input: string, choice: string): string {
  const { written } = findWrittenMotion(input, undefined) ?? {}
  return written ? input.replace(written, () => choice) : input
}

function toRotationPattern(pattern: SequencePattern, rule: MotionRule, options: MoveInputCommandOptions): SequencePattern | undefined {
  const rotation = getRuleRotation(rule, options)
  if (!rotation) return undefined
  const writtenSteps = pattern.steps.map(({ accepts }) => accepts[0])
  const isInSet = (directions: readonly (readonly string[])[]) => writtenSteps.every((written) => directions.some((group) => group.some((direction) => direction === written)))
  const sameDirections = rotation.directionSets?.find((directions) => isInSet(directions)) ?? []
  const steps = pattern.steps.map(({ accepts, ...step }, index) => {
    const [written] = accepts
    const group = sameDirections.find((directions) => directions.some((direction) => direction === written)) ?? []
    return {
      ...step,
      accepts: typeof accepts === 'string' ? accepts : [...accepts, ...group.filter((direction) => direction !== written)],
      maxGapFrames: index === 0 ? undefined : rotation.maxFrames ?? Number.MAX_SAFE_INTEGER,
    }
  })
  const { directionSets, gradings, maxFrames } = rotation
  return { ...pattern, steps, maxFrames, turn: directionSets && { gradings } }
}

function alignSteps(written: readonly string[], shortcut: readonly string[], offset = 0): (number | undefined)[] {
  const [firstWritten, ...writtenRest] = written
  const [first, ...rest] = shortcut
  if (first === undefined || firstWritten === undefined) return shortcut.map(() => undefined)
  if (first === firstWritten) return [offset, ...alignSteps(writtenRest, rest, offset + 1)]
  const countPlaces = (places: readonly (number | undefined)[]) => places.filter((place) => place !== undefined).length
  const withoutWritten = alignSteps(writtenRest, shortcut, offset + 1)
  const withoutStep = [undefined, ...alignSteps(written, rest, offset)]
  return countPlaces(withoutStep) > countPlaces(withoutWritten) ? withoutStep : withoutWritten
}

function findPlaces(written: string, shortcut: string): (number | undefined)[] {
  if (written.length !== shortcut.length) return alignSteps([...written], [...shortcut])
  return [...shortcut].map((digit, index) => digit === written[index] ? index : undefined)
}

function avoidLeftOutDirections(steps: readonly DirectionStepMatch[], shortcut: string, written: string): DirectionStepMatch[] {
  const places = findPlaces(written, shortcut)
  return steps.map((step, index) => {
    const from = Math.max(-1, ...places.slice(0, index).flatMap((place) => place ?? [])) + 1
    const to = places.slice(index).find((place) => place !== undefined)
    const leftOut = index === 0 && places[0] === undefined ? [] : [...written.slice(from, to)].filter((digit) => digit !== shortcut[index])
    return leftOut.length > 0 ? { ...step, avoids: leftOut.map((digit) => getStepForDigit(digit)) } : step
  })
}

function withFormRules(pattern: SequencePattern, motion: string, { forms = [] }: MotionRule): SequencePattern {
  const form = forms.find((candidate) => {
    const accepted = candidate.steps.split(MOTION_STEP_SEPARATOR)
    return accepted.length === motion.length && accepted.every((digits, index) => digits.includes(motion.charAt(index)))
  })
  const gaps = form?.stepGapFrames
  const steps = gaps === undefined ? pattern.steps : pattern.steps.map((step, index) => (
    index === 0 ? step : { ...step, maxGapFrames: typeof gaps === 'number' ? gaps : gaps[index - 1] }
  ))
  return { ...pattern, steps, direct: form?.direct }
}

function createPattern(motion: string, input: string, options: MoveInputCommandOptions): SequencePattern {
  const { motions } = options
  const { written = motion, rule = {}, stageIndex = 0 } = findWrittenMotion(input, motions, options.buttonAliases) ?? {}
  const chargeDurations = getStageOption(options.chargeDurations, stageIndex)
  const directions = moveInputToCommand(motion, { motions: { [motion]: rule }, chargeDurations, exact: true }).stages[0]?.directions
  if (directions?.kind !== DIRECTION_PATTERN_KIND.SEQUENCE) throw new Error(`A drill cannot ask for “${motion}”.`)
  const rotation = toRotationPattern(directions, rule, options)
  if (rotation) return rotation
  const isCharge = directions.steps.some(({ minHoldFrames }) => minHoldFrames !== undefined)
  if (isCharge) return directions
  const pattern = withFormRules(directions, motion, rule)
  return motion === written ? pattern : { ...pattern, steps: avoidLeftOutDirections(pattern.steps, motion, written) }
}

function mergeCharges(patterns: readonly SequencePattern[]): SequencePattern[] {
  const merged = new Map<string, SequencePattern>()
  for (const [index, pattern] of patterns.entries()) {
    const [charge, ...motion] = pattern.steps
    const isCharge = charge?.minHoldFrames !== undefined
    const key = isCharge ? JSON.stringify(motion) : String(index)
    const [other] = merged.get(key)?.steps ?? []
    merged.set(key, other && charge && typeof other.accepts !== 'string' && typeof charge.accepts !== 'string'
      ? { ...pattern, steps: [{ ...charge, accepts: [...other.accepts, ...charge.accepts] }, ...motion] }
      : pattern)
  }
  return [...merged.values()]
}

function withPatterns(command: SequenceCommand, patterns: readonly DirectionPattern[]): SequenceCommand {
  const [only, ...others] = patterns
  const directions = others.length > 0 ? { kind: DIRECTION_PATTERN_KIND.ALTERNATIVES, patterns: [...patterns] } : only
  const drilledIndex = command.stages.findIndex((stage) => stage.directions !== undefined)
  return { ...command, stages: command.stages.map((stage, index) => index === drilledIndex ? { ...stage, directions } : stage) }
}

export function selectButtons(command: SequenceCommand, chosen: readonly string[]): SequenceCommand {
  if (chosen.length === 0) return command
  const stages = command.stages.map((stage) => ({
    ...stage,
    buttons: stage.buttons?.map((event) => ({ ...event, groups: event.groups.filter((group) => group.every((button) => chosen.includes(button))) })),
  }))
  return { ...command, stages }
}

type ChosenInputs = {
  command: SequenceCommand
  shown: SequenceCommand
}

export function createChosenInputs(input: string, chosen: readonly string[], options: MoveInputCommandOptions): ChosenInputs {
  const command = moveInputToCommand(input, { ...options, exact: true })
  const patterns = chosen.map((motion) => createPattern(motion, input, options))
  return { command: withPatterns(command, mergeCharges(patterns)), shown: withPatterns(command, patterns) }
}
