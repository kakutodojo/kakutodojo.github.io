import { BUTTON_EDGE, getMatchedInputName, getPresses, INPUT_EDGE_KIND, MATCHED_INPUT_KIND, type ButtonEdge, type CommandDescription, type DirectionDescription, type MatchedInput } from '@/engine'
import { SEQUENCE_CHECK, type SequenceCheck } from '@/engine/implementations/2d/sequence/checks'
import { DIRECTION_PATTERN_KIND, getTriggerEdges } from '@/engine/implementations/2d/sequence/command'
import { getHoldSpan, getMatchedEntryTick, measureButtons } from '@/engine/implementations/2d/sequence/matched-inputs'
import { isStepInRegion } from '@/engine/implementations/2d/sequence/samples'
import { isDirectionRegion } from '@/engine/implementations/2d/sequence/validation'
import { ATTEMPT_END_REASON } from '@/engine/implementations/game-modes/input-exercise'
import { toTickSpan, type FailedTry, type MeasuredButton, type MissedCheck, type TickSpan } from '@/engine/observers/input-analysis'
import { GRADE_DRIVER, type GradeDriver, type InputQualityReport } from '@/engine/observers/input-quality'
import { getRequiredDirections, getStageInputs, INPUT_PART, MIN_CHORD_BUTTONS, type InputPart, type OpenHold } from '@/engine/observers/input-quality-parts'
import type { UnseenInput } from '@/engine/observers/input-real-time'
import type { Drill, DrillResult, InputBeforeGo } from './drill-session'
import { countEventButtons, getMotionOptions, type ButtonEvents, type MotionSteps } from './input-timing'

export type CauseDrillContext = Pick<Drill, 'goal' | 'moves' | 'cancelledMoveName' | 'buttons'>

const FIRST_STAGE_INDEX = 0
const MIN_INHUMAN_TRANSITIONS = 2
const MIN_NOTED_HOLD_FRAMES = 2
const UNKNOWN_INPUT = ''

export const MISS_SUBJECT = { BUTTON: 'button', MOVE: 'move' } as const
type MissSubject = typeof MISS_SUBJECT[keyof typeof MISS_SUBJECT]

export const DIRECTION_PROGRESS = {
  START: 'start',
  CONTINUE: 'continue',
  REPEAT: 'repeat',
  SKIPPED: 'skipped',
} as const
type DirectionProgress = typeof DIRECTION_PROGRESS[keyof typeof DIRECTION_PROGRESS]

export const ATTEMPT_CAUSE_KIND = {
  PERFECT: 'perfect',
  SLOW_TRANSITION: 'slow-transition',
  LATE_REPEATED_TAP: 'late-repeated-tap',
  BUTTON_TIMING: 'button-timing',
  CHORD_SPREAD: 'chord-spread',
  HOLD_LENGTH: 'hold-length',
  FOLLOW_UP_TIMING: 'follow-up-timing',
  LATE_CANCEL: 'late-cancel',
  IGNORED_EARLY_PRESS: 'ignored-early-press',
  SUCCEEDED_AFTER_RETRY: 'succeeded-after-retry',
  EXTRA_BUTTONS: 'extra-buttons',
  WRONG_CHOSEN_INPUT: 'wrong-chosen-input',
  RULE_REQUIRED_INPUT: 'rule-required-input',
  RULE_SCORE_TOO_LOW: 'rule-score-too-low',
  MOVE_PRIORITY_CLASH: 'move-priority-clash',
  BUTTON_TOO_LATE: 'button-too-late',
  BUTTON_TOO_EARLY: 'button-too-early',
  CANCEL_TOO_LATE: 'cancel-too-late',
  CHARGE_TO_BUTTON_LATE: 'charge-to-button-late',
  CHORD_TOO_WIDE: 'chord-too-wide',
  MOTION_STEP_TOO_SLOW: 'motion-step-too-slow',
  DOUBLE_TAP_HOLD_TOO_LONG: 'double-tap-hold-too-long',
  DOUBLE_TAP_NEUTRAL_TOO_LONG: 'double-tap-neutral-too-long',
  DOUBLE_TAP_STRAY_DIRECTION: 'double-tap-stray-direction',
  BUTTON_RELEASED_TOO_EARLY: 'button-released-too-early',
  HOLD_DURATION_MISSED: 'hold-duration-missed',
  TURN_TOO_SLOW: 'turn-too-slow',
  FOLLOW_UP_MISSED: 'follow-up-missed',
  CHARGE_TOO_SHORT: 'charge-too-short',
  MISSING_DIRECTION: 'missing-direction',
  INCOMPLETE_MOTION: 'incomplete-motion',
  BUTTON_BEFORE_DIRECTION: 'button-before-direction',
  MISSING_BUTTON: 'missing-button',
  INPUT_TOO_SHORT: 'input-too-short',
  EARLY_PRESS_FAILED: 'early-press-failed',
  STARTED_BEFORE_GO: 'started-before-go',
  NO_INPUT: 'no-input',
  INPUT_NOT_COMPLETED: 'input-not-completed',
} as const

export type NeededButtons = { pressed?: ButtonEvents; released?: ButtonEvents }

type ButtonMiss = {
  actual: number
  allowed: number
  subject: MissSubject
  buttons: readonly string[]
  isPartOfStage: boolean
  needed: NeededButtons
  direction?: string
}

export type AttemptCause = { evidence?: TickSpan } & (
  | { kind: typeof ATTEMPT_CAUSE_KIND.PERFECT; cancelledMoveFrames?: number; isInhuman?: boolean; openHold?: OpenHold }
  | { kind: typeof ATTEMPT_CAUSE_KIND.SLOW_TRANSITION; from: string; to: string; offsetFrames: number }
  | { kind: typeof ATTEMPT_CAUSE_KIND.LATE_REPEATED_TAP; step: string; offsetFrames: number }
  | { kind: typeof ATTEMPT_CAUSE_KIND.BUTTON_TIMING; button: string; cueButtons: readonly string[]; isRelease: boolean; direction: string; offsetFrames: number }
  | { kind: typeof ATTEMPT_CAUSE_KIND.CHORD_SPREAD; buttons: readonly string[]; offsetFrames: number }
  | { kind: typeof ATTEMPT_CAUSE_KIND.HOLD_LENGTH; input: string; offsetFrames: number }
  | { kind: typeof ATTEMPT_CAUSE_KIND.FOLLOW_UP_TIMING; offsetFrames: number }
  | { kind: typeof ATTEMPT_CAUSE_KIND.LATE_CANCEL; buttons: readonly string[]; frames: number; minFrames: number }
  | { kind: typeof ATTEMPT_CAUSE_KIND.IGNORED_EARLY_PRESS; inputs: readonly string[]; framesEarly: readonly number[] }
  | { kind: typeof ATTEMPT_CAUSE_KIND.SUCCEEDED_AFTER_RETRY; failedTries: number; firstTryCause?: AttemptCause }
  | { kind: typeof ATTEMPT_CAUSE_KIND.EXTRA_BUTTONS; buttons: readonly string[]; count: number }
  | { kind: typeof ATTEMPT_CAUSE_KIND.WRONG_CHOSEN_INPUT; usedInputId: string; isButton: boolean }
  | { kind: typeof ATTEMPT_CAUSE_KIND.RULE_REQUIRED_INPUT; underlyingCause?: AttemptCause }
  | { kind: typeof ATTEMPT_CAUSE_KIND.RULE_SCORE_TOO_LOW; score: number; scoreCause?: AttemptCause }
  | { kind: typeof ATTEMPT_CAUSE_KIND.MOVE_PRIORITY_CLASH; moveCommandId?: string; hasExtraButtons: boolean }
  | ButtonMiss & { kind: typeof ATTEMPT_CAUSE_KIND.BUTTON_TOO_LATE }
  | ButtonMiss & { kind: typeof ATTEMPT_CAUSE_KIND.BUTTON_TOO_EARLY }
  | { kind: typeof ATTEMPT_CAUSE_KIND.CANCEL_TOO_LATE; actual: number; allowed: number }
  | { kind: typeof ATTEMPT_CAUSE_KIND.CHARGE_TO_BUTTON_LATE; actual: number; allowed: number; buttons: readonly string[] }
  | { kind: typeof ATTEMPT_CAUSE_KIND.CHORD_TOO_WIDE; actual: number; allowed: number; buttons: readonly string[]; chord: ButtonEvents; hasRelease: boolean }
  | { kind: typeof ATTEMPT_CAUSE_KIND.MOTION_STEP_TOO_SLOW; actual: number; allowed: number; from: string; to: string }
  | { kind: typeof ATTEMPT_CAUSE_KIND.DOUBLE_TAP_HOLD_TOO_LONG; actual: number; allowed: number; step: string }
  | { kind: typeof ATTEMPT_CAUSE_KIND.DOUBLE_TAP_NEUTRAL_TOO_LONG; actual: number; allowed: number; step: string }
  | { kind: typeof ATTEMPT_CAUSE_KIND.DOUBLE_TAP_STRAY_DIRECTION }
  | { kind: typeof ATTEMPT_CAUSE_KIND.BUTTON_RELEASED_TOO_EARLY }
  | { kind: typeof ATTEMPT_CAUSE_KIND.HOLD_DURATION_MISSED; actual: number; allowed: number; input: string }
  | { kind: typeof ATTEMPT_CAUSE_KIND.TURN_TOO_SLOW; actual: number; allowed: number }
  | { kind: typeof ATTEMPT_CAUSE_KIND.FOLLOW_UP_MISSED; actual: number; allowed: number; isDash: boolean }
  | { kind: typeof ATTEMPT_CAUSE_KIND.CHARGE_TOO_SHORT; input: string; held: number; required: number }
  | { kind: typeof ATTEMPT_CAUSE_KIND.MISSING_DIRECTION; step: string; progress: DirectionProgress }
  | { kind: typeof ATTEMPT_CAUSE_KIND.INCOMPLETE_MOTION; directions: DirectionDescription; neededPresses?: ButtonEvents }
  | { kind: typeof ATTEMPT_CAUSE_KIND.BUTTON_BEFORE_DIRECTION; buttons: readonly string[]; needed: NeededButtons; step: string }
  | { kind: typeof ATTEMPT_CAUSE_KIND.MISSING_BUTTON; events: ButtonEvents; afterMotion: boolean; isWrongMove: boolean }
  | { kind: typeof ATTEMPT_CAUSE_KIND.INPUT_TOO_SHORT; unseen: UnseenInput }
  | { kind: typeof ATTEMPT_CAUSE_KIND.EARLY_PRESS_FAILED; inputs: readonly string[]; framesEarly: number }
  | { kind: typeof ATTEMPT_CAUSE_KIND.STARTED_BEFORE_GO; underlyingCause?: AttemptCause }
  | { kind: typeof ATTEMPT_CAUSE_KIND.NO_INPUT }
  | { kind: typeof ATTEMPT_CAUSE_KIND.INPUT_NOT_COMPLETED }
)

function getLastMatchedSpan(matched: readonly MatchedInput[] = []): TickSpan | undefined {
  return matched.length === 0 ? undefined : toTickSpan(Math.max(...matched.map((entry) => getMatchedEntryTick(entry))))
}

function getMoveSpan({ command, tick }: DrillResult): TickSpan {
  return toTickSpan(command?.tick ?? tick)
}

function getLastInputSpan({ command, report }: DrillResult): TickSpan | undefined {
  return command ? toTickSpan(command.tick) : getLastMatchedSpan(report?.analysis.matched)
}

type EarlyPress = { tick: number; inputs: readonly string[]; framesEarly: number }

export function getEarlyPresses({ analysis }: InputQualityReport): EarlyPress[] {
  return (analysis.earlyInputs ?? []).map(({ inputs, framesEarly }) => ({
    tick: Math.max(...inputs.map((entry) => entry.kind === MATCHED_INPUT_KIND.HOLD ? entry.startTick : entry.tick)),
    inputs: inputs.map((entry) => getMatchedInputName(entry)),
    framesEarly,
  }))
}

export function hasOnlyDirections({ stages }: CommandDescription): boolean {
  return stages.every(({ buttons = [] }) => buttons.length === 0)
}

function isDirectionEntry(entry: MatchedInput): boolean {
  return entry.kind === MATCHED_INPUT_KIND.DIRECTION || (entry.kind === MATCHED_INPUT_KIND.HOLD && entry.inputKind === MATCHED_INPUT_KIND.DIRECTION)
}

function getLastGoalDirection(description: DirectionDescription | undefined): string | undefined {
  if (!description) return undefined
  const last = getMotionOptions(description)[0]?.at(-1)
  return last?.region ?? last?.accepts?.[0]
}

function getStageDirection(matched: readonly MatchedInput[], stage: number, goal: CommandDescription): string | undefined {
  return getRequiredDirections(getStageInputs(matched, stage)).at(-1)?.step ?? getLastGoalDirection(goal.stages[stage]?.directions)
}

export function isTapStage(goal: CommandDescription, stage: number): boolean {
  return goal.stages[stage]?.directions?.pattern === DIRECTION_PATTERN_KIND.TAP
    && goal.stages[stage - 1]?.directions?.pattern === DIRECTION_PATTERN_KIND.TAP
}

function isButtonEntry(entry: MatchedInput): entry is Extract<MatchedInput, { kind: typeof MATCHED_INPUT_KIND.BUTTON }> {
  return entry.kind === MATCHED_INPUT_KIND.BUTTON
}

function getButtonNames(buttons: readonly MeasuredButton[]): string[] {
  return buttons.map(({ button }) => button)
}

function hasPress(buttons: readonly MeasuredButton[]): boolean {
  return buttons.some(({ edge }) => edge === BUTTON_EDGE.PRESS)
}

function countCommandButtons(description: CommandDescription | undefined): number {
  return description?.stages.reduce((total, { buttons = [] }) => total + countEventButtons(buttons), 0) ?? 0
}

function selectEdgeEvents(events: ButtonEvents, edge: ButtonEdge): ButtonEvents {
  return events.filter(({ trigger }) => getTriggerEdges(trigger).includes(edge))
}

function getNeededEvents(measured: readonly MeasuredButton[], events: ButtonEvents, edge: ButtonEdge): ButtonEvents | undefined {
  const buttons = getButtonNames(measured.filter((button) => button.edge === edge))
  if (buttons.length === 0) return undefined
  const edgeEvents = selectEdgeEvents(events, edge)
  return countEventButtons(edgeEvents) >= MIN_CHORD_BUTTONS ? edgeEvents : [{ groups: [buttons], trigger: edge }]
}

function getNeededButtons(measured: readonly MeasuredButton[], events: ButtonEvents): NeededButtons {
  return {
    pressed: getNeededEvents(measured, events, BUTTON_EDGE.PRESS),
    released: getNeededEvents(measured, events, BUTTON_EDGE.RELEASE),
  }
}

// The goal analysis omits partial chords.
function getPressedChordPart(command: DrillResult['command'], matched: readonly MatchedInput[], stage: number, events: ButtonEvents): MeasuredButton[] {
  const pressEvents = selectEdgeEvents(events, BUTTON_EDGE.PRESS)
  const wanted = pressEvents.flatMap(({ groups }) => groups.flat())
  const previousTick = Math.max(...matched.filter((entry) => entry.stage < stage).map((entry) => getMatchedEntryTick(entry)))
  const presses = getPresses(command?.matched ?? []).filter(({ button, tick }) => tick > previousTick && wanted.includes(button))
  const pressed = [...new Set(presses.map(({ button }) => button))]
  return pressed.length < countEventButtons(pressEvents) ? pressed.map((button) => ({ button, edge: BUTTON_EDGE.PRESS })) : []
}

function countEnteredSteps(steps: MotionSteps, matched: readonly MatchedInput[]): number {
  const last = matched.at(-1)
  if (!last) return 0
  const reached = steps.flatMap(({ region, accepts = [] }, index) => region === getMatchedInputName(last) || accepts.includes(getMatchedInputName(last)) ? [index + 1] : [])
  return reached.find((count) => count >= matched.length) ?? reached.at(-1) ?? 0
}

function getShortHold(steps: MotionSteps, matched: readonly MatchedInput[]): AttemptCause | undefined {
  for (const hold of matched) {
    if (hold.kind !== MATCHED_INPUT_KIND.HOLD) continue
    const required = steps.find(({ region, accepts = [], minHoldFrames }) => (
      minHoldFrames !== undefined && (region === hold.input || accepts.includes(hold.input))
    ))?.minHoldFrames
    if (required !== undefined && hold.heldFrames < required) {
      return { kind: ATTEMPT_CAUSE_KIND.CHARGE_TOO_SHORT, input: hold.input, held: hold.heldFrames, required, evidence: getHoldSpan(hold) }
    }
  }
  return undefined
}

function getProgress(options: readonly MotionSteps[], matched: readonly MatchedInput[]): { steps: MotionSteps; entered: number } {
  const [written = []] = options
  if (options.length === 1) return { steps: written, entered: countEnteredSteps(written, matched) }
  return options
    .map((steps) => ({ steps, entered: countEnteredSteps(steps, matched) }))
    .reduce((best, option) => option.entered > best.entered ? option : best, { steps: [], entered: 0 })
}

type MissContext = {
  drill: CauseDrillContext
  subject: MissSubject
}

type MissCauseBuilder = (miss: MissedCheck, context: MissContext) => AttemptCause

function getStageButtons({ goal }: CauseDrillContext, stage: number): ButtonEvents {
  return goal.stages[stage]?.buttons ?? []
}

export function reachesLimit({ actual, allowed }: Pick<MissedCheck, 'actual' | 'allowed'>): boolean {
  return actual >= allowed
}

const MISS_CAUSE_BUILDERS: Readonly<Record<string, MissCauseBuilder>> = {
  [SEQUENCE_CHECK.BUTTON_WINDOW]: ({ stage, actual, allowed, inputs: { buttons = [], direction } = {} }, { drill, subject }) => {
    const events = getStageButtons(drill, stage)
    return {
      kind: reachesLimit({ actual, allowed }) ? ATTEMPT_CAUSE_KIND.BUTTON_TOO_LATE : ATTEMPT_CAUSE_KIND.BUTTON_TOO_EARLY,
      actual,
      allowed,
      subject,
      buttons: getButtonNames(buttons),
      isPartOfStage: buttons.length < countEventButtons(events),
      needed: getNeededButtons(buttons, events),
      direction,
    }
  },
  [SEQUENCE_CHECK.CANCEL_WINDOW]: ({ actual, allowed }) => ({ kind: ATTEMPT_CAUSE_KIND.CANCEL_TOO_LATE, actual, allowed }),
  [SEQUENCE_CHECK.CHARGE_TO_BUTTON]: ({ actual, allowed, inputs: { buttons = [] } = {} }) => (
    { kind: ATTEMPT_CAUSE_KIND.CHARGE_TO_BUTTON_LATE, actual, allowed, buttons: getButtonNames(buttons) }
  ),
  [SEQUENCE_CHECK.CHORD_WINDOW]: ({ stage, actual, allowed, inputs: { buttons = [] } = {} }, { drill }) => ({
    kind: ATTEMPT_CAUSE_KIND.CHORD_TOO_WIDE,
    actual,
    allowed,
    buttons: getButtonNames(buttons),
    chord: getStageButtons(drill, stage),
    hasRelease: buttons.some(({ edge }) => edge === BUTTON_EDGE.RELEASE),
  }),
  [SEQUENCE_CHECK.DIRECTION_STEP_GAP]: ({ actual, allowed, inputs: { direction = UNKNOWN_INPUT, nextDirection = UNKNOWN_INPUT } = {} }) => (
    { kind: ATTEMPT_CAUSE_KIND.MOTION_STEP_TOO_SLOW, actual, allowed, from: direction, to: nextDirection }
  ),
  [SEQUENCE_CHECK.DOUBLE_TAP_HOLD]: ({ actual, allowed, inputs: { direction = UNKNOWN_INPUT } = {} }) => (
    { kind: ATTEMPT_CAUSE_KIND.DOUBLE_TAP_HOLD_TOO_LONG, actual, allowed, step: direction }
  ),
  [SEQUENCE_CHECK.DOUBLE_TAP_NEUTRAL]: ({ actual, allowed, inputs: { direction = UNKNOWN_INPUT } = {} }) => (
    { kind: ATTEMPT_CAUSE_KIND.DOUBLE_TAP_NEUTRAL_TOO_LONG, actual, allowed, step: direction }
  ),
  [SEQUENCE_CHECK.DOUBLE_TAP_DIRECTION]: () => ({ kind: ATTEMPT_CAUSE_KIND.DOUBLE_TAP_STRAY_DIRECTION }),
  [SEQUENCE_CHECK.HELD_BUTTONS]: () => ({ kind: ATTEMPT_CAUSE_KIND.BUTTON_RELEASED_TOO_EARLY }),
  [SEQUENCE_CHECK.HOLD_DURATIONS]: ({ actual, allowed, inputs: { heldInput = UNKNOWN_INPUT } = {} }) => (
    { kind: ATTEMPT_CAUSE_KIND.HOLD_DURATION_MISSED, actual, allowed, input: heldInput }
  ),
  [SEQUENCE_CHECK.TURN_DURATION]: ({ actual, allowed }) => ({ kind: ATTEMPT_CAUSE_KIND.TURN_TOO_SLOW, actual, allowed }),
  [SEQUENCE_CHECK.MISSING_DIRECTION]: ({ inputs: { direction = UNKNOWN_INPUT } = {} }) => (
    { kind: ATTEMPT_CAUSE_KIND.MISSING_DIRECTION, step: direction, progress: DIRECTION_PROGRESS.SKIPPED }
  ),
  [SEQUENCE_CHECK.STAGE_GAPS]: ({ stage, actual, allowed }, { drill }) => (
    { kind: ATTEMPT_CAUSE_KIND.FOLLOW_UP_MISSED, actual, allowed, isDash: isTapStage(drill.goal, stage) }
  ),
} satisfies Record<SequenceCheck, MissCauseBuilder>

export function getMissCause(miss: MissedCheck, context: MissContext): AttemptCause | undefined {
  const cause = MISS_CAUSE_BUILDERS[miss.check]?.(miss, context)
  return cause && { ...cause, evidence: miss.span ?? toTickSpan(miss.tick) }
}

function getMissingInputCause(
  { stage, matched: allMatched, directionsComplete }: FailedTry,
  drill: CauseDrillContext,
  { isWrongMove = false, command }: TryOptions,
): AttemptCause | undefined {
  const { directions, buttons = [] } = drill.goal.stages[stage] ?? {}
  const matched = allMatched.filter((entry) => entry.stage === stage && isDirectionEntry(entry))
  const options = directions ? getMotionOptions(directions) : []
  const shortHold = getShortHold(options.flat(), matched)
  if (shortHold) return shortHold
  if (buttons.length > 0 && (!directions || directionsComplete)) {
    return { kind: ATTEMPT_CAUSE_KIND.MISSING_BUTTON, events: buttons, afterMotion: directions !== undefined, isWrongMove }
  }
  if (!directions) return undefined
  const { steps, entered } = getProgress(options, matched)
  const next = steps[entered]
  const step = next?.region ?? next?.accepts?.[0]
  const stageEntries = allMatched.filter((entry) => entry.stage === stage)
  const stageButtons = measureButtons(stageEntries)
  const entries = hasPress(stageButtons) ? stageButtons : getPressedChordPart(command, allMatched, stage, buttons)
  const needed = getNeededButtons(entries, buttons)
  if (step === undefined) return { kind: ATTEMPT_CAUSE_KIND.INCOMPLETE_MOTION, directions, neededPresses: needed.pressed }
  const previous = drill.goal.stages[stage - 1]?.directions
  const lastStep = isTapStage(drill.goal, stage) ? previous?.steps?.[0] : steps[entered - 1]
  // The button cue would omit the second tap.
  if (lastStep?.accepts?.includes(step)) return { kind: ATTEMPT_CAUSE_KIND.MISSING_DIRECTION, step, progress: DIRECTION_PROGRESS.REPEAT }
  const expectsDirectionBeforeButton = drill.cancelledMoveName === undefined
  if (expectsDirectionBeforeButton && entries.length > 0 && entered > 0 && entered === steps.length - 1) {
    const lastPress = getPresses(stageEntries).at(-1)
    return { kind: ATTEMPT_CAUSE_KIND.BUTTON_BEFORE_DIRECTION, buttons: getButtonNames(entries), needed, step, evidence: lastPress && toTickSpan(lastPress.tick) }
  }
  return { kind: ATTEMPT_CAUSE_KIND.MISSING_DIRECTION, step, progress: entered === 0 && stage === FIRST_STAGE_INDEX ? DIRECTION_PROGRESS.START : DIRECTION_PROGRESS.CONTINUE }
}

type TryOptions = { subject?: MissSubject; isWrongMove?: boolean; command?: DrillResult['command'] }

function getTryCause(failedTry: FailedTry, drill: CauseDrillContext, options: TryOptions = {}): AttemptCause {
  const miss = failedTry.missed?.at(-1)
  return (miss && getMissCause(miss, { drill, subject: options.subject ?? MISS_SUBJECT.BUTTON }))
    ?? getMissingInputCause(failedTry, drill, options)
    ?? { kind: ATTEMPT_CAUSE_KIND.INPUT_NOT_COMPLETED }
}

function getRetryDetails(report: InputQualityReport | undefined, drill: CauseDrillContext): { firstTryCause?: AttemptCause; evidence?: TickSpan } {
  const firstTry = report?.analysis.earlierTries?.[0]
  if (!firstTry) return {}
  const firstTryCause = getTryCause(firstTry, drill)
  return { firstTryCause, evidence: firstTryCause.evidence ?? getLastMatchedSpan(firstTry.matched) }
}

function getPartCause(part: InputPart, stage: number, report: InputQualityReport, drill: CauseDrillContext): AttemptCause {
  const { matched, stageTimings } = report.analysis
  const { offsetFrames, span: evidence } = part
  switch (part.part) {
    case INPUT_PART.DIRECTION: {
      const [from = '', to = ''] = part.inputs
      return { kind: ATTEMPT_CAUSE_KIND.SLOW_TRANSITION, from, to, offsetFrames, evidence }
    }
    case INPUT_PART.REPEATED_TAP: {
      const [step = ''] = part.inputs
      return { kind: ATTEMPT_CAUSE_KIND.LATE_REPEATED_TAP, step, offsetFrames, evidence }
    }
    case INPUT_PART.BUTTON: {
      const [button = ''] = part.inputs
      const stageButtonEntries = matched.filter((entry) => entry.stage === stage).filter(isButtonEntry)
      const trigger = stageButtonEntries.find((entry) => entry.button === button)?.trigger ?? BUTTON_EDGE.PRESS
      const matchedCueButtons = [...new Set(stageButtonEntries.filter((entry) => entry.trigger === trigger).map((entry) => entry.button))]
      return {
        kind: ATTEMPT_CAUSE_KIND.BUTTON_TIMING,
        button,
        cueButtons: matchedCueButtons.length > 0 ? matchedCueButtons : [button],
        isRelease: trigger === BUTTON_EDGE.RELEASE,
        direction: getStageDirection(matched, stage, drill.goal) ?? '',
        offsetFrames,
        evidence,
      }
    }
    case INPUT_PART.CHORD:
      return { kind: ATTEMPT_CAUSE_KIND.CHORD_SPREAD, buttons: part.inputs, offsetFrames, evidence }
    case INPUT_PART.HOLD: {
      const [input = ''] = part.inputs
      return { kind: ATTEMPT_CAUSE_KIND.HOLD_LENGTH, input, offsetFrames, evidence }
    }
    case INPUT_PART.STAGE_GAP:
      return { kind: ATTEMPT_CAUSE_KIND.FOLLOW_UP_TIMING, offsetFrames, evidence }
    case INPUT_PART.CANCELLED_MOVE: {
      const { frames = 0, minFrames = 0 } = stageTimings[stage]?.cancelledMove ?? {}
      return { kind: ATTEMPT_CAUSE_KIND.LATE_CANCEL, buttons: part.inputs, frames, minFrames, evidence }
    }
  }
}

export function getExtraButtonsCause({ extraButtons }: Pick<InputQualityReport, 'extraButtons'>): AttemptCause {
  const [first, last] = [extraButtons[0], extraButtons.at(-1)]
  return {
    kind: ATTEMPT_CAUSE_KIND.EXTRA_BUTTONS,
    buttons: [...new Set(extraButtons.map(({ button }) => button))],
    count: extraButtons.length,
    evidence: first && last ? { startTick: first.tick, endTick: last.tick } : undefined,
  }
}

function getDriverCause(driver: GradeDriver, report: InputQualityReport, drill: CauseDrillContext): AttemptCause {
  switch (driver.kind) {
    case GRADE_DRIVER.PART:
      return getPartCause(driver.part, driver.stage, report, drill)
    case GRADE_DRIVER.EARLY_INPUT: {
      const early = getEarlyPresses(report)
      const last = early.at(-1)
      return {
        kind: ATTEMPT_CAUSE_KIND.IGNORED_EARLY_PRESS,
        inputs: last?.inputs ?? [],
        framesEarly: early.map(({ framesEarly }) => framesEarly),
        evidence: last && toTickSpan(last.tick),
      }
    }
    case GRADE_DRIVER.RETRY:
      return { kind: ATTEMPT_CAUSE_KIND.SUCCEEDED_AFTER_RETRY, failedTries: report.failedTries, ...getRetryDetails(report, drill) }
    case GRADE_DRIVER.EXTRA_BUTTON:
      return getExtraButtonsCause(report)
  }
}

function getSuccessCause({ report }: DrillResult, drill: CauseDrillContext): AttemptCause {
  if (report?.gradeDriver) return getDriverCause(report.gradeDriver, report, drill)
  // Short inputs can be frame-perfect by chance.
  const isInhuman = report?.stages.some(({ parts }) => parts.filter(({ part }) => part === INPUT_PART.DIRECTION).length >= MIN_INHUMAN_TRANSITIONS)
  const openHold = report?.stages.map((stage) => stage.openHold).find((hold) => hold !== undefined && hold.frames >= MIN_NOTED_HOLD_FRAMES)
  const cancelledMoveFrames = report?.analysis.stageTimings.find(({ cancelledMove }) => cancelledMove !== undefined)?.cancelledMove?.frames
  return { kind: ATTEMPT_CAUSE_KIND.PERFECT, cancelledMoveFrames, isInhuman, openHold }
}

export function toEarlyPressCause({ tick, inputs, framesEarly }: EarlyPress): AttemptCause {
  return { kind: ATTEMPT_CAUSE_KIND.EARLY_PRESS_FAILED, inputs, framesEarly, evidence: toTickSpan(tick) }
}

function findMatchingUnseenInput(cause: AttemptCause, { analysis, unseenInputs }: InputQualityReport, goal: CommandDescription): UnseenInput | undefined {
  switch (cause.kind) {
    case ATTEMPT_CAUSE_KIND.MISSING_BUTTON:
      return unseenInputs.filter((unseen) => unseen.inputKind === INPUT_EDGE_KIND.BUTTON && (
        selectEdgeEvents(cause.events, unseen.change).some(({ groups }) => groups.flat().includes(unseen.input))
      )).at(-1)
    case ATTEMPT_CAUSE_KIND.MISSING_DIRECTION:
    case ATTEMPT_CAUSE_KIND.BUTTON_BEFORE_DIRECTION: {
      const acceptsRelease = cause.kind === ATTEMPT_CAUSE_KIND.MISSING_DIRECTION && cause.progress === DIRECTION_PROGRESS.REPEAT
      const tapStage = isTapStage(goal, analysis.stage) ? analysis.stage - 1 : analysis.stage
      const tap = acceptsRelease ? getRequiredDirections(getStageInputs(analysis.matched, tapStage)).at(-1) : undefined
      for (let index = unseenInputs.length - 1; index >= 0; index -= 1) {
        const unseen = unseenInputs[index]
        if (unseen?.inputKind !== INPUT_EDGE_KIND.CONTROL || unseen.input !== cause.step) continue
        if (unseen.change !== BUTTON_EDGE.RELEASE || (
          tap?.step === unseen.input && tap.startTick < unseen.tick && unseen.tick <= tap.endTick
        )) return unseen
      }
      return undefined
    }
    case ATTEMPT_CAUSE_KIND.NO_INPUT:
    case ATTEMPT_CAUSE_KIND.INPUT_NOT_COMPLETED:
      return unseenInputs.at(-1)
    default:
      return undefined
  }
}

function toUnseenInputCause(unseen: UnseenInput): AttemptCause {
  return { kind: ATTEMPT_CAUSE_KIND.INPUT_TOO_SHORT, unseen, evidence: toTickSpan(unseen.tick) }
}

function getFailureReportCause(result: DrillResult, drill: CauseDrillContext, isWrongMove = false): AttemptCause {
  const { report, command } = result
  if (!report) return { kind: ATTEMPT_CAUSE_KIND.INPUT_NOT_COMPLETED, evidence: getLastInputSpan(result) }
  const { analysis, failedTries } = report
  const early = analysis.missed ? undefined : getEarlyPresses(report).at(-1)
  if (early) return toEarlyPressCause(early)
  const subject = isWrongMove && failedTries === 0 ? MISS_SUBJECT.MOVE : MISS_SUBJECT.BUTTON
  const cause = getTryCause(analysis, drill, { subject, isWrongMove, command: isWrongMove ? command : undefined })
  const unseen = findMatchingUnseenInput(cause, report, drill.goal)
  if (unseen) return toUnseenInputCause(unseen)
  return { ...cause, evidence: cause.evidence ?? getLastInputSpan(result) }
}

export function getEarlierTryCauses(result: DrillResult, drill: CauseDrillContext): AttemptCause[] {
  return (result.report?.analysis.earlierTries ?? []).map((failedTry) => getTryCause(failedTry, drill))
}

function getRawAttemptCause(result: DrillResult, drill: CauseDrillContext): AttemptCause {
  switch (result.reason) {
    case ATTEMPT_END_REASON.SUCCESS:
      return getSuccessCause(result, drill)
    case ATTEMPT_END_REASON.WRONG_MOVE: {
      if (result.report?.analysis.completed) {
        const moveCommandId = result.command?.commandId
        const moveDescription = moveCommandId === undefined ? undefined : drill.moves.get(moveCommandId)
        const goalButtons = countCommandButtons(drill.goal)
        const hasExtraButtons = goalButtons > 0 && countCommandButtons(moveDescription) > goalButtons
        return { kind: ATTEMPT_CAUSE_KIND.MOVE_PRIORITY_CLASH, moveCommandId, hasExtraButtons, evidence: getMoveSpan(result) }
      }
      return getFailureReportCause(result, drill, true)
    }
    case ATTEMPT_END_REASON.INPUT_NOT_COMPLETED: {
      if (result.usedInputId !== undefined) {
        return { kind: ATTEMPT_CAUSE_KIND.WRONG_CHOSEN_INPUT, usedInputId: result.usedInputId, isButton: drill.buttons.includes(result.usedInputId), evidence: getMoveSpan(result) }
      }
      const underlyingCause = getFailureReportCause(result, drill)
      return { kind: ATTEMPT_CAUSE_KIND.RULE_REQUIRED_INPUT, underlyingCause, evidence: underlyingCause.evidence }
    }
    case ATTEMPT_END_REASON.SCORE_TOO_LOW: {
      const { report } = result
      if (report?.score === undefined) return { kind: ATTEMPT_CAUSE_KIND.INPUT_NOT_COMPLETED, evidence: getLastInputSpan(result) }
      const scoreCause = report.gradeDriver && getDriverCause(report.gradeDriver, report, drill)
      return { kind: ATTEMPT_CAUSE_KIND.RULE_SCORE_TOO_LOW, score: report.score, scoreCause, evidence: scoreCause?.evidence }
    }
    case ATTEMPT_END_REASON.EARLY_INPUT: {
      const early = result.report && getEarlyPresses(result.report).at(-1)
      return early ? toEarlyPressCause(early) : getFailureReportCause(result, drill)
    }
    case ATTEMPT_END_REASON.INCOMPLETE:
      return getFailureReportCause(result, drill)
    case ATTEMPT_END_REASON.NO_INPUT: {
      const unseen = result.report?.unseenInputs.at(-1)
      return unseen ? toUnseenInputCause(unseen) : { kind: ATTEMPT_CAUSE_KIND.NO_INPUT }
    }
  }
}

function hasEnteredStep(steps: MotionSteps, { directions }: InputBeforeGo): boolean {
  return steps.some(({ region, accepts = [] }) => directions.some((direction) => (
    accepts.includes(direction) || (region !== undefined && isDirectionRegion(region) && isStepInRegion(direction, region))
  )))
}

function runsAcrossGo(steps: MotionSteps, { directions, directionsAfterGo }: InputBeforeGo): boolean {
  let entered = 0
  for (const direction of directions) if (steps[entered]?.accepts?.includes(direction)) entered += 1
  return steps.some((_, index) => {
    if (index === 0 || index > entered) return false
    return steps.slice(index).every(({ accepts = [] }, offset) => {
      const direction = directionsAfterGo[offset]
      return direction !== undefined && accepts.includes(direction)
    })
  })
}

function lostInputBeforeGo(cause: AttemptCause, { report }: DrillResult, beforeGo: InputBeforeGo, { goal }: CauseDrillContext): boolean {
  const isFirstStage = report?.analysis.stage === FIRST_STAGE_INDEX
  switch (cause.kind) {
    case ATTEMPT_CAUSE_KIND.NO_INPUT:
      return true
    case ATTEMPT_CAUSE_KIND.CHARGE_TOO_SHORT:
    case ATTEMPT_CAUSE_KIND.HOLD_DURATION_MISSED: {
      const isShort = cause.kind === ATTEMPT_CAUSE_KIND.CHARGE_TOO_SHORT || cause.actual < cause.allowed
      return isShort && report?.analysis.matched.some((entry) => (
        entry.kind === MATCHED_INPUT_KIND.HOLD
        && entry.startTick === beforeGo.heldUntilTick
        && entry.input === cause.input
      )) === true
    }
    case ATTEMPT_CAUSE_KIND.MISSING_DIRECTION: {
      if (cause.progress === DIRECTION_PROGRESS.REPEAT) return beforeGo.directions.some((direction) => direction === cause.step)
      const directions = goal.stages[FIRST_STAGE_INDEX]?.directions
      if (cause.progress === DIRECTION_PROGRESS.SKIPPED) {
        return isFirstStage && report.failedTries === 0 && directions !== undefined && getMotionOptions(directions).some((steps) => runsAcrossGo(steps, beforeGo))
      }
      return cause.progress === DIRECTION_PROGRESS.START && directions !== undefined
        && getMotionOptions(directions).some((steps) => hasEnteredStep(steps.slice(0, 1), beforeGo))
    }
    case ATTEMPT_CAUSE_KIND.INCOMPLETE_MOTION:
      return isFirstStage && getMotionOptions(cause.directions).some((steps) => hasEnteredStep(steps, beforeGo))
    case ATTEMPT_CAUSE_KIND.MISSING_BUTTON:
      return isFirstStage && !cause.afterMotion && cause.events.some(({ groups }) => groups.flat().some((button) => beforeGo.buttons.includes(button)))
    default:
      return false
  }
}

export function getAttemptCause(result: DrillResult, drill: CauseDrillContext): AttemptCause {
  const cause = getRawAttemptCause(result, drill)
  if (!result.beforeGo || !lostInputBeforeGo(cause, result, result.beforeGo, drill)) return cause
  return { kind: ATTEMPT_CAUSE_KIND.STARTED_BEFORE_GO, underlyingCause: cause.kind === ATTEMPT_CAUSE_KIND.NO_INPUT ? undefined : cause }
}
