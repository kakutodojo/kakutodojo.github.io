import { AXIS_NEUTRAL, AXIS_POSITIVE, isIntegerAtLeast } from '@/engine'
import {
  DIRECTION_STEP_VECTOR,
  NEUTRAL_NUMPAD_DIRECTION,
  NUMPAD_DIRECTION_STEPS,
  type DirectionStep,
} from '@/engine/implementations/2d/directions'
import {
  BUTTON_TRIGGER_KIND,
  DIRECTION_PATTERN_KIND,
  DIRECTION_REGION,
  MIN_HOLD_FRAMES,
  MIN_STAGE_GAP_FRAMES,
  SEQUENCE_COMMAND_KIND,
  type ButtonEvent,
  type ButtonTrigger,
  type CancelledMove,
  type CommandStage,
  type DirectionPattern,
  type RotationPattern,
  type RouteGrading,
  type DirectionRegion,
  type DirectionStepMatch,
  type SequenceCommand,
} from '@/engine/implementations/2d/sequence/command'
import { DEFAULT_GRADER, GRADE_MARK_KEYS, NO_GRADER, type GradeMarks, type Grader } from '@/engine/observers/graders'
import { MOVE_INPUT_TRIGGER, parseMoveInput, type MoveInputStep, type MoveInputTrigger } from './move-input'
import { getHeldInput, SIMULTANEOUS_INPUT_SEPARATOR } from './eddieinput-grammar'
import { DOUBLE_TAP_COUNT, getMiddleDirections, MOTION_STEP_SEPARATOR } from './motion-notation.js'

const DEFAULT_CHARGE_FRAMES = 40
const DEFAULT_TAP_GAP_FRAMES = 14
const DEFAULT_ROTATION_MIN_DIRECTIONS = 4
const DEFAULT_ROTATION_COUNT = 1
const DOUBLE_TAP_GAP_INTERVALS = 2

export type DurationBounds = {
  min?: number
  max?: number
}

type PerStage<T> = T | readonly (T | undefined)[]

export type RotationPatternOptions = Partial<Omit<RotationPattern, 'kind' | 'exampleSteps'>>

type MotionForm = {
  steps: string
  buttons?: readonly string[]
  sameButtonsAs?: string
  stepGapFrames?: number | readonly number[]
  priority?: number
  // Allows only neutral between steps.
  direct?: boolean
}

const DEFAULT_GRADER_NAME = 'default'

type GraderDefinition = { count: 'frames' } & GradeMarks & Grader

export type GradingRule = {
  length?: Readonly<Record<string, { perfect?: number; grader?: string }>>
  // Turn timing excludes the opening hold.
  motion?: { perfect: number; grader?: string }
}

export type MotionRule = {
  priority?: number
  choices?: readonly string[]
  // Accepted forms start with the full motion. Defaults to the written form.
  forms?: readonly MotionForm[]
  stepGapFrames?: number
  lateButtonFrames?: number
  chargeToButtonFrames?: number
  doubleTapFrames?: number
  grading?: readonly ({ choice: string } & GradingRule)[]
  rotation?: Omit<RotationPatternOptions, 'directionSets' | 'gradings'> & {
    // Each set allows any order, such as “2 4 6 789”.
    directionSets?: readonly string[]
  }
}

export type AlternativePatternInput = string | DirectionPattern

export type AlternativesOption =
  | readonly AlternativePatternInput[]
  | readonly (readonly AlternativePatternInput[] | undefined)[]

export type MoveInputCommandOptions = {
  id?: string
  // Numbers set exact gaps. Only per-stage entries time from attempt start.
  stageGaps?: PerStage<number | DurationBounds>
  holdDurations?: PerStage<number | DurationBounds>
  holdRelease?: boolean
  chargeDurations?: PerStage<number | DurationBounds>
  tapWindowFrames?: number
  regions?: Readonly<Record<string, DirectionRegion>>
  rotation?: PerStage<boolean | RotationPatternOptions>
  alternatives?: AlternativesOption
  motions?: Readonly<Record<string, MotionRule>>
  graders?: Readonly<Record<string, GraderDefinition>>
  grading?: GradingRule & { choices?: readonly string[] }
  priority?: number
  // Requires the written input despite reader shortcuts.
  exact?: boolean
  cancelledMove?: CancelledMove
  buttonAliases?: Readonly<Record<string, readonly string[]>>
}

function assertFrameCount(value: number | undefined, name: string, minimum = 1) {
  if (value !== undefined && !isIntegerAtLeast(value, minimum)) throw new Error(`Invalid ${name}.`)
}

export function getStageOption<T>(value: PerStage<T> | undefined, stageIndex: number, scalarApplies = true): T | undefined {
  if (value === undefined) return undefined
  // Array.isArray cannot narrow readonly arrays out of the other branch.
  const isList = (option: PerStage<T>): option is readonly (T | undefined)[] => Array.isArray(option)
  if (isList(value)) return value[stageIndex]
  return scalarApplies ? value : undefined
}

function toBounds(value: number | DurationBounds | undefined, numberIsExact: boolean, name: string, minimum: number) {
  if (value === undefined) return undefined
  const bounds: DurationBounds = typeof value === 'number'
    ? { min: value, max: numberIsExact ? value : undefined }
    : value
  assertFrameCount(bounds.min, `${name} min`, minimum)
  assertFrameCount(bounds.max, `${name} max`, minimum)
  if (bounds.min !== undefined && bounds.max !== undefined && bounds.max < bounds.min) {
    throw new Error(`Invalid ${name}: max below min.`)
  }
  return bounds.min === undefined && bounds.max === undefined ? undefined : bounds
}

export function getStepForDigit(digit: string): DirectionStep {
  const step = NUMPAD_DIRECTION_STEPS.get(digit)
  if (!step) throw new Error(`Unknown direction “${digit}”.`)
  return step
}

function getMotionDigits(stage: MoveInputStep): string[] {
  return [stage.chargedDirection, ...stage.directions].filter((digit) => digit !== undefined)
}

export function getMotionKey({ chargedDirection, directions }: MoveInputStep): string {
  return `${chargedDirection === undefined ? '' : getHeldInput(chargedDirection)}${directions.join('')}`
}

export function getMotionRule(stage: MoveInputStep, { motions, exact, buttonAliases }: Pick<MoveInputCommandOptions, 'motions' | 'exact' | 'buttonAliases'>): MotionRule {
  const key = getMotionKey(stage)
  const rule = motions && Object.hasOwn(motions, key) ? motions[key] ?? {} : {}
  if (exact) return { ...rule, forms: undefined, rotation: undefined }
  const writtenGroups = combineDistinct(stage.buttons.flatMap(({ ids }) => ids.map((id) => expandButtonToken(id, buttonAliases))))
  const usesButtons = ({ buttons }: MotionForm) => !buttons || buttons.some((button) => (
    expandButtonToken(button, buttonAliases).some((group) => (
      writtenGroups.some((written) => written.length === group.length && group.every((id) => written.includes(id)))
    ))
  ))
  const unusable = rule.forms?.filter((form) => !usesButtons(form)).map(({ steps }) => steps.replaceAll(MOTION_STEP_SEPARATOR, '')) ?? []
  return { ...rule, forms: rule.forms?.filter((form) => usesButtons(form)), choices: rule.choices?.filter((choice) => !unusable.includes(choice)) }
}

function isDoubleTapStage(stage: MoveInputStep): boolean {
  return stage.buttons.length === 0
    && stage.chargedDirection === undefined
    && stage.directions.length === DOUBLE_TAP_COUNT
    && stage.directions[0] === stage.directions[1]
    && stage.directions[0] !== NEUTRAL_NUMPAD_DIRECTION
}

function getDefaultChargeRegion(digit: string): DirectionRegion | undefined {
  const step = NUMPAD_DIRECTION_STEPS.get(digit)
  if (!step) return undefined
  const { x, y } = DIRECTION_STEP_VECTOR[step]
  if (x !== AXIS_NEUTRAL) return x === AXIS_POSITIVE ? DIRECTION_REGION.FORWARD : DIRECTION_REGION.BACK
  if (y !== AXIS_NEUTRAL) return y === AXIS_POSITIVE ? DIRECTION_REGION.UP : DIRECTION_REGION.DOWN
  return undefined
}

function getChargeRegion(digit: string, options: MoveInputCommandOptions): DirectionRegion {
  const region = options.regions?.[digit] ?? getDefaultChargeRegion(digit)
  if (!region) throw new Error(`Invalid charge direction “${digit}”.`)
  return region
}

function createButtonTrigger(trigger: MoveInputTrigger): ButtonTrigger {
  if (trigger === MOVE_INPUT_TRIGGER.RELEASE) return { kind: BUTTON_TRIGGER_KIND.RELEASE }
  if (trigger === MOVE_INPUT_TRIGGER.HOLD) {
    return { kind: BUTTON_TRIGGER_KIND.HOLD, minFrames: MIN_HOLD_FRAMES, release: true }
  }
  return { kind: BUTTON_TRIGGER_KIND.PRESS }
}

function combinations(items: readonly string[], size: number): string[][] {
  if (size === 0) return [[]]
  return items.flatMap((item, index) => combinations(items.slice(index + 1), size - 1).map((rest) => [item, ...rest]))
}

function expandButtonToken(token: string, aliases: MoveInputCommandOptions['buttonAliases']): string[][] {
  if (!aliases) return [[token]]
  const exact = Object.hasOwn(aliases, token) ? aliases[token] : undefined
  if (exact) return exact.map((button) => [button])
  for (const [alias, buttons] of Object.entries(aliases)) {
    const count = token.length / alias.length
    if (count > 1 && Number.isInteger(count) && alias.repeat(count) === token) return combinations(buttons, count)
  }
  return [[token]]
}

function combineDistinct(optionLists: readonly (readonly string[][])[]): string[][] {
  return optionLists.reduce<string[][]>((groups, options) => groups
    .flatMap((group) => options.map((option) => [...group, ...option]))
    .filter((group) => new Set(group).size === group.length), [[]])
}

function createButtonEvents({ buttons }: MoveInputStep, { buttonAliases }: MoveInputCommandOptions): ButtonEvent[] {
  const events = buttons.map(({ ids, trigger }) => ({
    groups: combineDistinct(ids.map((id) => expandButtonToken(id, buttonAliases))),
    trigger: createButtonTrigger(trigger),
  }))
  if (combineDistinct(events.map(({ groups }) => groups)).length === 0) {
    const tokens = buttons.flatMap(({ ids }) => ids)
    throw new Error(`Buttons “${tokens.join(SIMULTANEOUS_INPUT_SEPARATOR)}” need more distinct buttons than their aliases provide.`)
  }
  return events
}

function createDirectionSteps(stage: MoveInputStep, options: MoveInputCommandOptions): DirectionStepMatch[] {
  const digits = getMotionDigits(stage)
  if (stage.chargedDirection !== undefined && digits.length === 1) {
    throw new Error(`Charge move input “${stage.chargedDirection}” needs a motion.`)
  }
  return digits.map((digit, index) => {
    if (index === 0 && stage.chargedDirection !== undefined) {
      return { accepts: options.exact ? [getStepForDigit(digit)] : getChargeRegion(digit, options), minHoldFrames: DEFAULT_CHARGE_FRAMES }
    }
    return {
      accepts: options.regions?.[digit] ?? [getStepForDigit(digit)],
      fresh: index > 0 && digit === digits[index - 1] ? true : undefined,
    }
  })
}

function applyChargeDuration(
  steps: DirectionStepMatch[],
  stage: MoveInputStep,
  stageIndex: number,
  options: MoveInputCommandOptions,
): DirectionStepMatch[] {
  const bounds = toBounds(getStageOption(options.chargeDurations, stageIndex, stage.chargedDirection !== undefined), false, 'charge', MIN_HOLD_FRAMES)
  const [charge, ...motion] = steps
  if (!bounds || !charge || (typeof charge.accepts !== 'string' && charge.minHoldFrames === undefined)) return steps
  const minHoldFrames = bounds.min ?? charge.minHoldFrames
  const maxHoldFrames = bounds.max ?? charge.maxHoldFrames
  if (minHoldFrames !== undefined && maxHoldFrames !== undefined && maxHoldFrames < minHoldFrames) {
    throw new Error('Invalid charge: max below min.')
  }
  return [{ ...charge, minHoldFrames, maxHoldFrames }, ...motion]
}

function createDirectionPattern(stage: MoveInputStep, stageIndex: number, options: MoveInputCommandOptions): DirectionPattern | undefined {
  const isOnlyNeutral = stage.buttons.length === 0 && stage.directions.every((digit) => digit === NEUTRAL_NUMPAD_DIRECTION)
  const steps = isOnlyNeutral && stage.chargedDirection === undefined ? [] : createDirectionSteps(stage, options)
  if (steps.length === 0) return undefined
  return { kind: DIRECTION_PATTERN_KIND.SEQUENCE, steps: applyChargeDuration(steps, stage, stageIndex, options) }
}

type StageDraft = {
  stage: CommandStage
  writtenIndex?: number
  rule: MotionRule
}

function createStageDrafts(input: string, options: MoveInputCommandOptions): StageDraft[] {
  return parseMoveInput(input).flatMap((stage, writtenIndex): StageDraft[] => {
    const [digit] = stage.directions
    const rule = getMotionRule(stage, options)
    if (isDoubleTapStage(stage) && digit) {
      const directions = { kind: DIRECTION_PATTERN_KIND.TAP, step: getStepForDigit(digit) }
      const { doubleTapFrames } = rule
      const maxGapFromPrevious = options.tapWindowFrames ?? (doubleTapFrames === undefined ? DEFAULT_TAP_GAP_FRAMES : doubleTapFrames * DOUBLE_TAP_GAP_INTERVALS)
      assertFrameCount(maxGapFromPrevious, 'tap window frames')
      // Avoid treating the two 6s in 236236 as a dash.
      const secondTap: DirectionPattern = { ...directions, fromNeutral: true }
      return [{ stage: { directions }, writtenIndex, rule: {} }, { stage: { directions: secondTap, maxGapFromPrevious, doubleTapFrames }, rule }]
    }
    const directions = createDirectionPattern(stage, writtenIndex, options)
    const buttons = stage.buttons.length > 0 ? createButtonEvents(stage, options) : undefined
    if (!directions && !buttons) throw new Error(`Move input “${input}” has an empty stage.`)
    return [{ stage: { directions, buttons }, writtenIndex, rule }]
  })
}

type StageSurroundings = {
  laterStages: readonly CommandStage[]
  firstDirectionalIndex: number | undefined
  longestMotion: number
  rule: MotionRule
}

type StageOptionMapper = (
  stage: CommandStage,
  writtenIndex: number,
  options: MoveInputCommandOptions,
  surroundings: StageSurroundings,
) => CommandStage

function getMotionLength({ directions }: CommandStage): number {
  return directions?.kind === DIRECTION_PATTERN_KIND.SEQUENCE ? directions.steps.length : 0
}

const withStageGap: StageOptionMapper = (stage, writtenIndex, options) => {
  const bounds = toBounds(getStageOption(options.stageGaps, writtenIndex, writtenIndex > 0), true, 'stage gap', MIN_STAGE_GAP_FRAMES)
  if (!bounds) return stage
  return { ...stage, minGapFromPrevious: bounds.min, maxGapFromPrevious: bounds.max }
}

function sharesButton(first: ButtonEvent, second: ButtonEvent): boolean {
  const buttons = second.groups.flat()
  return first.groups.flat().some((button) => buttons.includes(button))
}

const withHoldDuration: StageOptionMapper = (stage, writtenIndex, options, { laterStages }) => {
  if (!stage.buttons) return stage
  const bounds = toBounds(getStageOption(options.holdDurations, writtenIndex), false, 'button hold', MIN_HOLD_FRAMES)
  const buttons = stage.buttons.map((event) => {
    if (event.trigger.kind !== BUTTON_TRIGGER_KIND.HOLD) return event
    const minFrames = bounds?.min ?? event.trigger.minFrames
    const maxFrames = bounds?.max
    if (maxFrames !== undefined && maxFrames < minFrames) throw new Error('Invalid button hold: max below min.')
    // A separate release stage lets the hold finish earlier.
    const nextUses = laterStages.map((later) => later.buttons?.filter((other) => sharesButton(other, event)) ?? []).find((uses) => uses.length > 0)
    const release = options.holdRelease ?? nextUses?.some(({ trigger }) => trigger.kind === BUTTON_TRIGGER_KIND.RELEASE) !== true
    if (maxFrames !== undefined && !release) {
      throw new Error('A button hold with a maximum needs a release in the same stage. Use the stage gap to limit a separate release.')
    }
    return { ...event, trigger: { kind: BUTTON_TRIGGER_KIND.HOLD, minFrames, maxFrames, release } }
  })
  return { ...stage, buttons }
}

function parseAlternativePattern(
  input: AlternativePatternInput,
  writtenIndex: number,
  options: MoveInputCommandOptions,
): DirectionPattern {
  if (typeof input !== 'string') return input
  const [stage, ...others] = parseMoveInput(input)
  if (!stage || others.length > 0) throw new Error(`Alternative pattern “${input}” must be one stage.`)
  if (stage.buttons.length > 0) throw new Error(`Alternative pattern “${input}” cannot include buttons.`)
  const pattern = createDirectionPattern(stage, writtenIndex, options)
  if (!pattern) throw new Error(`Alternative pattern “${input}” has no directions.`)
  return pattern
}

function isPerStageAlternatives(
  value: AlternativesOption,
): value is readonly (readonly AlternativePatternInput[] | undefined)[] {
  return value.some((entry) => Array.isArray(entry) || entry === undefined)
}

function getStageAlternatives(
  value: AlternativesOption,
  stageIndex: number,
  firstDirectionalStage: number | undefined,
): readonly AlternativePatternInput[] | undefined {
  if (isPerStageAlternatives(value)) return value[stageIndex]
  return stageIndex === firstDirectionalStage ? value : undefined
}

const withAlternatives: StageOptionMapper = (stage, writtenIndex, options, { firstDirectionalIndex, rule }) => {
  if (!options.alternatives || !stage.directions) return stage
  const alternatives = getStageAlternatives(options.alternatives, writtenIndex, firstDirectionalIndex)
  if (!alternatives || alternatives.length === 0) return stage
  if (stage.directions.kind === DIRECTION_PATTERN_KIND.TAP) throw new Error('A double tap cannot have alternatives.')
  return {
    ...stage,
    directions: {
      kind: DIRECTION_PATTERN_KIND.ALTERNATIVES,
      patterns: [
        ...(stage.directions.kind === DIRECTION_PATTERN_KIND.ALTERNATIVES ? stage.directions.patterns : [stage.directions]),
        ...alternatives.map((alternative) => withStepGaps(parseAlternativePattern(alternative, writtenIndex, options), rule.stepGapFrames)),
      ],
    },
  }
}

type GradingOptions = Pick<MoveInputCommandOptions, 'graders' | 'grading'>

function getGrader(name: string | undefined, graders: MoveInputCommandOptions['graders'] = {}): Grader {
  if (name === undefined || name === DEFAULT_GRADER_NAME) return DEFAULT_GRADER
  const definition = Object.hasOwn(graders, name) ? graders[name] : undefined
  if (!definition) throw new Error(`Unknown grader “${name}”.`)
  const { short, long } = definition
  if (short || long) return { short, long }
  const marks: GradeMarks = Object.fromEntries(GRADE_MARK_KEYS
    .filter((grade) => definition[grade] !== undefined)
    .map((grade) => [grade, definition[grade]]))
  return { short: marks, long: marks }
}

function getRouteGradings({ choices = [], grading: rules = [] }: MotionRule, { graders, grading: drillGrading }: GradingOptions): RouteGrading[] {
  return choices.flatMap((choice) => {
    const own = drillGrading?.choices?.includes(choice) === false ? undefined : drillGrading
    const rule = rules.find((candidate) => candidate.choice === choice)
    const lengths = Object.entries({ ...rule?.length, ...own?.length }).filter(([digit]) => getMiddleDirections(choice).includes(digit))
    const motion = own?.motion ?? rule?.motion
    if (lengths.length === 0 && !motion) return []
    if (motion && !lengths.some(([, { grader }]) => grader === NO_GRADER)) throw new Error(`The length of “${choice}” needs a direction that can be held for any length.`)
    return [{
      route: [...choice].map((digit) => getStepForDigit(digit)),
      length: Object.fromEntries(lengths.map(([digit, { perfect, grader }]) => (
        [getStepForDigit(digit), { perfect, grader: grader === NO_GRADER ? NO_GRADER : getGrader(grader, graders) }]
      ))),
      motion: motion && { perfect: motion.perfect, grader: getGrader(motion.grader, graders) },
    }]
  })
}

export function getRuleRotation(rule: MotionRule, options: GradingOptions): RotationPatternOptions | undefined {
  const { rotation } = rule
  if (!rotation) return undefined
  const gradings = getRouteGradings(rule, options)
  return {
    ...rotation,
    gradings: gradings.length > 0 ? gradings : undefined,
    directionSets: rotation.directionSets?.map((set) => set.split(MOTION_STEP_SEPARATOR).map((digits) => [...digits].map((digit) => getStepForDigit(digit)))),
  }
}

const withRotation: StageOptionMapper = (stage, writtenIndex, options, { firstDirectionalIndex, longestMotion, rule }) => {
  if (stage.directions?.kind !== DIRECTION_PATTERN_KIND.SEQUENCE) return stage
  const ruleRotation = getRuleRotation(rule, writtenIndex === firstDirectionalIndex ? options : { graders: options.graders })
  const option = getStageOption(options.rotation, writtenIndex, getMotionLength(stage) === longestMotion) ?? ruleRotation
  if (!option) return stage
  const { minDirections = DEFAULT_ROTATION_MIN_DIRECTIONS, rotations = DEFAULT_ROTATION_COUNT, ...limits } = { ...ruleRotation, ...(option === true ? {} : option) }
  assertFrameCount(minDirections, 'rotation minDirections')
  assertFrameCount(rotations, 'rotation count')
  const exampleSteps = stage.directions.steps.flatMap(({ accepts }) => Array.isArray(accepts) ? accepts.slice(0, 1) : [])
  return { ...stage, directions: { kind: DIRECTION_PATTERN_KIND.ROTATION, minDirections, rotations, ...limits, exampleSteps } }
}

function withStepGaps(pattern: DirectionPattern, stepGapFrames: MotionForm['stepGapFrames']): DirectionPattern {
  if (pattern.kind === DIRECTION_PATTERN_KIND.ALTERNATIVES) return { ...pattern, patterns: pattern.patterns.map((alternative) => withStepGaps(alternative, stepGapFrames)) }
  if (pattern.kind !== DIRECTION_PATTERN_KIND.SEQUENCE || stepGapFrames === undefined) return pattern
  const getGap = (index: number) => typeof stepGapFrames === 'number' ? stepGapFrames : stepGapFrames[index - 1]
  return { ...pattern, steps: pattern.steps.map((step, index) => index === 0 ? step : { ...step, maxGapFrames: getGap(index) }) }
}

function createFormPattern({ steps, stepGapFrames, priority, direct }: MotionForm, written: DirectionPattern, defaultGapFrames: number | undefined): DirectionPattern {
  const charge = written.kind === DIRECTION_PATTERN_KIND.SEQUENCE ? written.steps.find(({ minHoldFrames }) => minHoldFrames !== undefined) : undefined
  return withStepGaps({
    kind: DIRECTION_PATTERN_KIND.SEQUENCE,
    steps: steps.split(MOTION_STEP_SEPARATOR).map((digits, index) => (
      index === 0 && charge ? charge : { accepts: [...digits].map((digit) => getStepForDigit(digit)) }
    )),
    priority,
    direct,
  }, stepGapFrames ?? defaultGapFrames)
}

const withMotionRule: StageOptionMapper = (stage, _writtenIndex, _options, { rule }) => {
  const { forms = [], stepGapFrames, lateButtonFrames, chargeToButtonFrames, doubleTapFrames } = rule
  const { directions } = stage
  if (!directions) return stage
  const [form, ...otherForms] = forms.map((entry) => createFormPattern(entry, directions, stepGapFrames))
  const accepted: DirectionPattern | undefined = form && otherForms.length > 0
    ? { kind: DIRECTION_PATTERN_KIND.ALTERNATIVES, patterns: [form, ...otherForms] }
    : form
  return { ...stage, priority: rule.priority, directions: accepted ?? withStepGaps(directions, stepGapFrames), lateButtonFrames, chargeToButtonFrames, doubleTapFrames }
}

const STAGE_OPTION_MAPPERS: readonly StageOptionMapper[] = [
  withStageGap,
  withHoldDuration,
  withRotation,
  withMotionRule,
  withAlternatives,
]

export function moveInputToCommand(
  input: string,
  givenOptions: MoveInputCommandOptions = {},
): SequenceCommand {
  const options = givenOptions.exact ? { ...givenOptions, alternatives: undefined, regions: undefined } : givenOptions
  const drafts = createStageDrafts(input, options)
  const firstDirectionalIndex = drafts.find(({ stage }) => stage.directions !== undefined)?.writtenIndex
  const longestMotion = Math.max(...drafts.map(({ stage }) => getMotionLength(stage)))
  return {
    id: options.id ?? input.trim(),
    kind: SEQUENCE_COMMAND_KIND,
    priority: options.priority ?? drafts.at(-1)?.rule.priority,
    cancelledMove: options.cancelledMove,
    stages: drafts.map(({ stage, writtenIndex, rule }, index) => {
      if (writtenIndex === undefined) return stage
      const laterStages = drafts.slice(index + 1).map((draft) => draft.stage)
      return STAGE_OPTION_MAPPERS.reduce(
        (mapped, mapper) => mapper(mapped, writtenIndex, options, { laterStages, firstDirectionalIndex, longestMotion, rule }),
        stage,
      )
    }),
  }
}
