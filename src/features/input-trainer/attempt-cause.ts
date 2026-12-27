import { BUTTON_EDGE, getMatchedInputName, INPUT_EDGE_KIND, MATCHED_INPUT_KIND, type CommandDescription, type DirectionDescription, type MatchedInput } from '@/engine'
import { SEQUENCE_CHECK, type SequenceCheck } from '@/engine/implementations/2d/sequence/checks'
import { BUTTON_TRIGGER_KIND, DIRECTION_PATTERN_KIND } from '@/engine/implementations/2d/sequence/command'
import { LENIENCY, type RequestedLeniency } from '@/engine/implementations/2d/sequence/leniency'
import { isDiagonalStep, isStepInRegion } from '@/engine/implementations/2d/sequence/samples'
import { isDirectionRegion, isDirectionStep } from '@/engine/implementations/2d/sequence/validation'
import { ATTEMPT_END_REASON } from '@/engine/implementations/game-modes/input-exercise'
import type { FailedTry, MissedCheck } from '@/engine/observers/input-analysis'
import { GRADE_DRIVER, type GradeDriver, type InputQualityReport } from '@/engine/observers/input-quality'
import { INPUT_PART, MIN_CHORD_BUTTONS, type InputPart } from '@/engine/observers/input-quality-parts'
import type { UnseenInput } from '@/engine/observers/input-real-time'
import type { Drill, DrillResult, InputBeforeGo } from './drill-session'
import { getMotionOptions, type MotionSteps } from './input-timing'

type CauseDrillContext = Pick<Drill, 'goal' | 'moves' | 'cancelledMoveName' | 'buttons'>

const FIRST_STAGE_INDEX = 0

export const MISS_SUBJECT = { BUTTON: 'button', MOVE: 'move' } as const
type MissSubject = typeof MISS_SUBJECT[keyof typeof MISS_SUBJECT]

export const DIRECTION_PROGRESS = {
  START: 'start',
  CONTINUE: 'continue',
  REPEAT: 'repeat',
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
  USED_LENIENCY: 'used-leniency',
  IGNORED_EARLY_PRESS: 'ignored-early-press',
  SUCCEEDED_AFTER_RETRY: 'succeeded-after-retry',
  WRONG_CHOSEN_INPUT: 'wrong-chosen-input',
  RULE_REQUIRED_INPUT: 'rule-required-input',
  RULE_NOT_FIRST_TRY: 'rule-not-first-try',
  RULE_GRADE_TOO_LOW: 'rule-grade-too-low',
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
  SKIPPED_DIAGONAL: 'skipped-diagonal',
  NEGATIVE_EDGE_DISALLOWED: 'negative-edge-disallowed',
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

type ButtonEvents = NonNullable<CommandDescription['stages'][number]['buttons']>
type InputGrade = NonNullable<InputQualityReport['grade']>

export type AttemptCause =
  | { kind: typeof ATTEMPT_CAUSE_KIND.PERFECT; cancelledMoveFrames?: number }
  | { kind: typeof ATTEMPT_CAUSE_KIND.SLOW_TRANSITION; from: string; to: string; offsetFrames: number }
  | { kind: typeof ATTEMPT_CAUSE_KIND.LATE_REPEATED_TAP; step: string; offsetFrames: number }
  | { kind: typeof ATTEMPT_CAUSE_KIND.BUTTON_TIMING; button: string; cueButtons: readonly string[]; isRelease: boolean; direction: string; offsetFrames: number }
  | { kind: typeof ATTEMPT_CAUSE_KIND.CHORD_SPREAD; buttons: readonly string[]; offsetFrames: number }
  | { kind: typeof ATTEMPT_CAUSE_KIND.HOLD_LENGTH; input: string; offsetFrames: number }
  | { kind: typeof ATTEMPT_CAUSE_KIND.FOLLOW_UP_TIMING; offsetFrames: number }
  | { kind: typeof ATTEMPT_CAUSE_KIND.LATE_CANCEL; buttons: readonly string[]; frames: number; minFrames: number }
  | { kind: typeof ATTEMPT_CAUSE_KIND.USED_LENIENCY; leniency: string; direction?: string }
  | { kind: typeof ATTEMPT_CAUSE_KIND.IGNORED_EARLY_PRESS; inputs: readonly string[]; framesEarly: readonly number[] }
  | { kind: typeof ATTEMPT_CAUSE_KIND.SUCCEEDED_AFTER_RETRY; failedTries: number; firstTryCause?: AttemptCause }
  | { kind: typeof ATTEMPT_CAUSE_KIND.WRONG_CHOSEN_INPUT; usedInputId: string; isButton: boolean }
  | { kind: typeof ATTEMPT_CAUSE_KIND.RULE_REQUIRED_INPUT; underlyingCause?: AttemptCause }
  | { kind: typeof ATTEMPT_CAUSE_KIND.RULE_NOT_FIRST_TRY; failedTries: number; firstTryCause?: AttemptCause }
  | { kind: typeof ATTEMPT_CAUSE_KIND.RULE_GRADE_TOO_LOW; grade: InputGrade; gradeCause?: AttemptCause }
  | { kind: typeof ATTEMPT_CAUSE_KIND.MOVE_PRIORITY_CLASH; moveCommandId?: string; hasExtraButtons: boolean }
  | { kind: typeof ATTEMPT_CAUSE_KIND.BUTTON_TOO_LATE; actual: number; allowed: number; subject: MissSubject; buttons?: readonly string[]; isRelease?: boolean; direction?: string }
  | { kind: typeof ATTEMPT_CAUSE_KIND.BUTTON_TOO_EARLY; actual: number; allowed: number; subject: MissSubject; buttons?: readonly string[]; isRelease?: boolean; direction?: string }
  | { kind: typeof ATTEMPT_CAUSE_KIND.CANCEL_TOO_LATE; actual: number; allowed: number }
  | { kind: typeof ATTEMPT_CAUSE_KIND.CHARGE_TO_BUTTON_LATE; actual: number; allowed: number }
  | { kind: typeof ATTEMPT_CAUSE_KIND.CHORD_TOO_WIDE; actual: number; allowed: number; buttons?: readonly string[] }
  | { kind: typeof ATTEMPT_CAUSE_KIND.MOTION_STEP_TOO_SLOW; actual: number; allowed: number; from: string; to: string }
  | { kind: typeof ATTEMPT_CAUSE_KIND.DOUBLE_TAP_HOLD_TOO_LONG; actual: number; allowed: number; step: string }
  | { kind: typeof ATTEMPT_CAUSE_KIND.DOUBLE_TAP_NEUTRAL_TOO_LONG; actual: number; allowed: number; step: string }
  | { kind: typeof ATTEMPT_CAUSE_KIND.DOUBLE_TAP_STRAY_DIRECTION }
  | { kind: typeof ATTEMPT_CAUSE_KIND.BUTTON_RELEASED_TOO_EARLY }
  | { kind: typeof ATTEMPT_CAUSE_KIND.HOLD_DURATION_MISSED; actual: number; allowed: number; input?: string }
  | { kind: typeof ATTEMPT_CAUSE_KIND.TURN_TOO_SLOW; actual: number; allowed: number }
  | { kind: typeof ATTEMPT_CAUSE_KIND.FOLLOW_UP_MISSED; actual: number; allowed: number; isDash: boolean }
  | { kind: typeof ATTEMPT_CAUSE_KIND.SKIPPED_DIAGONAL }
  | { kind: typeof ATTEMPT_CAUSE_KIND.NEGATIVE_EDGE_DISALLOWED }
  | { kind: typeof ATTEMPT_CAUSE_KIND.CHARGE_TOO_SHORT; input: string; held: number; required: number }
  | { kind: typeof ATTEMPT_CAUSE_KIND.MISSING_DIRECTION; step: string; progress: DirectionProgress }
  | { kind: typeof ATTEMPT_CAUSE_KIND.INCOMPLETE_MOTION; directions: DirectionDescription; buttons?: readonly string[] }
  | { kind: typeof ATTEMPT_CAUSE_KIND.BUTTON_BEFORE_DIRECTION; buttons: readonly string[]; step: string }
  | { kind: typeof ATTEMPT_CAUSE_KIND.MISSING_BUTTON; events: ButtonEvents; afterMotion: boolean; isWrongMove: boolean }
  | { kind: typeof ATTEMPT_CAUSE_KIND.INPUT_TOO_SHORT; unseen: UnseenInput }
  | { kind: typeof ATTEMPT_CAUSE_KIND.EARLY_PRESS_FAILED; inputs: readonly string[]; framesEarly: number }
  | { kind: typeof ATTEMPT_CAUSE_KIND.STARTED_BEFORE_GO; underlyingCause?: AttemptCause }
  | { kind: typeof ATTEMPT_CAUSE_KIND.NO_INPUT }
  | { kind: typeof ATTEMPT_CAUSE_KIND.INPUT_NOT_COMPLETED }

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
  const fromMatched = matched.filter((entry) => entry.stage === stage && isDirectionEntry(entry)).at(-1)
  return fromMatched ? getMatchedInputName(fromMatched) : getLastGoalDirection(goal.stages[stage]?.directions)
}

function isTapStage(goal: CommandDescription, stage: number): boolean {
  return goal.stages[stage]?.directions?.pattern === DIRECTION_PATTERN_KIND.TAP
    && goal.stages[stage - 1]?.directions?.pattern === DIRECTION_PATTERN_KIND.TAP
}

type StageButtons = { buttons: readonly string[]; isRelease: boolean }

function isButtonEntry(entry: MatchedInput): entry is Extract<MatchedInput, { kind: typeof MATCHED_INPUT_KIND.BUTTON }> {
  return entry.kind === MATCHED_INPUT_KIND.BUTTON
}

function readMatchedButtons(entries: readonly MatchedInput[]): StageButtons | undefined {
  const buttonEntries = entries.filter(isButtonEntry)
  if (buttonEntries.length === 0) return undefined
  const presses = buttonEntries.filter((entry) => entry.trigger === BUTTON_EDGE.PRESS)
  const chosen = presses.length > 0 ? presses : buttonEntries.filter((entry) => entry.trigger === BUTTON_EDGE.RELEASE)
  if (chosen.length === 0) return undefined
  return {
    buttons: [...new Set(chosen.map((entry) => entry.button))],
    isRelease: presses.length === 0,
  }
}

function getStageButtons(matched: readonly MatchedInput[], stage: number, command?: DrillResult['command']): StageButtons | undefined {
  return readMatchedButtons(matched.filter((entry) => entry.stage === stage)) ?? readMatchedButtons(command?.matched ?? [])
}

function getStageHoldInput(matched: readonly MatchedInput[], stage: number): string | undefined {
  return matched.flatMap((entry) => entry.stage === stage && entry.kind === MATCHED_INPUT_KIND.HOLD ? [entry.input] : []).at(-1)
}

function getStageChordButtons(matched: readonly MatchedInput[], stage: number, command?: DrillResult['command']): readonly string[] | undefined {
  return [matched.filter((entry) => entry.stage === stage), command?.matched ?? []]
    .map((entries) => entries.flatMap((entry) => entry.kind === MATCHED_INPUT_KIND.BUTTON ? [entry.button] : []))
    .find((buttons) => buttons.length >= MIN_CHORD_BUTTONS)
}

function countCommandButtons(description: CommandDescription | undefined): number {
  return description?.stages.reduce((total, { buttons = [] }) => (
    total + buttons.reduce((stageTotal, { groups }) => stageTotal + (groups[0]?.length ?? 0), 0)
  ), 0) ?? 0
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
      return { kind: ATTEMPT_CAUSE_KIND.CHARGE_TOO_SHORT, input: hold.input, held: hold.heldFrames, required }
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
  matched: readonly MatchedInput[]
  command?: DrillResult['command']
}

type MissCauseBuilder = (miss: MissedCheck, context: MissContext) => AttemptCause

const MISS_CAUSE_BUILDERS: Readonly<Record<string, MissCauseBuilder>> = {
  [SEQUENCE_CHECK.BUTTON_WINDOW]: ({ stage, actual, allowed }, { drill, subject, matched, command }) => {
    const stageButtons = getStageButtons(matched, stage, command)
    return {
      kind: actual > allowed ? ATTEMPT_CAUSE_KIND.BUTTON_TOO_LATE : ATTEMPT_CAUSE_KIND.BUTTON_TOO_EARLY,
      actual,
      allowed,
      subject,
      buttons: stageButtons?.buttons,
      isRelease: stageButtons?.isRelease,
      direction: getStageDirection(matched, stage, drill.goal),
    }
  },
  [SEQUENCE_CHECK.CANCEL_WINDOW]: ({ actual, allowed }) => ({ kind: ATTEMPT_CAUSE_KIND.CANCEL_TOO_LATE, actual, allowed }),
  [SEQUENCE_CHECK.CHARGE_TO_BUTTON]: ({ actual, allowed }) => ({ kind: ATTEMPT_CAUSE_KIND.CHARGE_TO_BUTTON_LATE, actual, allowed }),
  [SEQUENCE_CHECK.CHORD_WINDOW]: ({ stage, actual, allowed }, { matched, command }) => (
    { kind: ATTEMPT_CAUSE_KIND.CHORD_TOO_WIDE, actual, allowed, buttons: getStageChordButtons(matched, stage, command) }
  ),
  [SEQUENCE_CHECK.DIRECTION_STEP_GAP]: ({ actual, allowed, direction = '', nextDirection = '' }) => (
    { kind: ATTEMPT_CAUSE_KIND.MOTION_STEP_TOO_SLOW, actual, allowed, from: direction, to: nextDirection }
  ),
  [SEQUENCE_CHECK.DOUBLE_TAP_HOLD]: ({ actual, allowed, direction = '' }) => ({ kind: ATTEMPT_CAUSE_KIND.DOUBLE_TAP_HOLD_TOO_LONG, actual, allowed, step: direction }),
  [SEQUENCE_CHECK.DOUBLE_TAP_NEUTRAL]: ({ actual, allowed, direction = '' }) => ({ kind: ATTEMPT_CAUSE_KIND.DOUBLE_TAP_NEUTRAL_TOO_LONG, actual, allowed, step: direction }),
  [SEQUENCE_CHECK.DOUBLE_TAP_DIRECTION]: () => ({ kind: ATTEMPT_CAUSE_KIND.DOUBLE_TAP_STRAY_DIRECTION }),
  [SEQUENCE_CHECK.HELD_BUTTONS]: () => ({ kind: ATTEMPT_CAUSE_KIND.BUTTON_RELEASED_TOO_EARLY }),
  [SEQUENCE_CHECK.HOLD_DURATIONS]: ({ stage, actual, allowed }, { matched }) => (
    { kind: ATTEMPT_CAUSE_KIND.HOLD_DURATION_MISSED, actual, allowed, input: getStageHoldInput(matched, stage) }
  ),
  [SEQUENCE_CHECK.TURN_DURATION]: ({ actual, allowed }) => ({ kind: ATTEMPT_CAUSE_KIND.TURN_TOO_SLOW, actual, allowed }),
  [SEQUENCE_CHECK.STAGE_GAPS]: ({ stage, actual, allowed }, { drill }) => (
    { kind: ATTEMPT_CAUSE_KIND.FOLLOW_UP_MISSED, actual, allowed, isDash: isTapStage(drill.goal, stage) }
  ),
  [LENIENCY.SKIPPED_DIAGONAL]: () => ({ kind: ATTEMPT_CAUSE_KIND.SKIPPED_DIAGONAL }),
  [LENIENCY.NEGATIVE_EDGE]: () => ({ kind: ATTEMPT_CAUSE_KIND.NEGATIVE_EDGE_DISALLOWED }),
} satisfies Record<SequenceCheck | RequestedLeniency, MissCauseBuilder>

export function getMissCause(miss: MissedCheck, context: MissContext): AttemptCause | undefined {
  return MISS_CAUSE_BUILDERS[miss.check]?.(miss, context)
}

function getMissingInputCause(
  { stage, matched: allMatched, directionsComplete }: FailedTry,
  drill: CauseDrillContext,
  isWrongMove: boolean,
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
  const stageButtons = getStageButtons(allMatched, stage)
  const pressButtons = stageButtons && !stageButtons.isRelease ? stageButtons.buttons : undefined
  if (step === undefined) return { kind: ATTEMPT_CAUSE_KIND.INCOMPLETE_MOTION, directions, buttons: pressButtons }
  const expectsDirectionBeforeButton = drill.cancelledMoveName === undefined
  if (expectsDirectionBeforeButton && pressButtons !== undefined && entered > 0 && entered === steps.length - 1) {
    return { kind: ATTEMPT_CAUSE_KIND.BUTTON_BEFORE_DIRECTION, buttons: pressButtons, step }
  }
  const previous = drill.goal.stages[stage - 1]?.directions
  const lastStep = isTapStage(drill.goal, stage) ? previous?.steps?.[0] : steps[entered - 1]
  if (lastStep?.accepts?.includes(step)) return { kind: ATTEMPT_CAUSE_KIND.MISSING_DIRECTION, step, progress: DIRECTION_PROGRESS.REPEAT }
  return { kind: ATTEMPT_CAUSE_KIND.MISSING_DIRECTION, step, progress: entered === 0 && stage === FIRST_STAGE_INDEX ? DIRECTION_PROGRESS.START : DIRECTION_PROGRESS.CONTINUE }
}

type TryOptions = { subject?: MissSubject; isWrongMove?: boolean; command?: DrillResult['command'] }

function getTryCause(failedTry: FailedTry, drill: CauseDrillContext, { subject = MISS_SUBJECT.BUTTON, isWrongMove = false, command }: TryOptions = {}): AttemptCause {
  const miss = failedTry.missed?.at(-1)
  return (miss && getMissCause(miss, { drill, subject, matched: failedTry.matched, command }))
    ?? getMissingInputCause(failedTry, drill, isWrongMove)
    ?? { kind: ATTEMPT_CAUSE_KIND.INPUT_NOT_COMPLETED }
}

function getFirstTryCause(report: InputQualityReport | undefined, drill: CauseDrillContext): AttemptCause | undefined {
  const firstTry = report?.analysis.earlierTries?.[0]
  return firstTry && getTryCause(firstTry, drill)
}

function getPartCause(part: InputPart, stage: number, report: InputQualityReport, drill: CauseDrillContext): AttemptCause {
  switch (part.part) {
    case INPUT_PART.DIRECTION: {
      const [from = '', to = ''] = part.inputs
      return { kind: ATTEMPT_CAUSE_KIND.SLOW_TRANSITION, from, to, offsetFrames: part.offsetFrames }
    }
    case INPUT_PART.REPEATED_TAP:
      return { kind: ATTEMPT_CAUSE_KIND.LATE_REPEATED_TAP, step: part.inputs[0] ?? '', offsetFrames: part.offsetFrames }
    case INPUT_PART.BUTTON: {
      const [button = ''] = part.inputs
      const stageButtonEntries = report.analysis.matched.filter((entry) => entry.stage === stage).filter(isButtonEntry)
      const trigger = stageButtonEntries.find((entry) => entry.button === button)?.trigger ?? BUTTON_EDGE.PRESS
      const matchedCueButtons = [...new Set(stageButtonEntries.filter((entry) => entry.trigger === trigger).map((entry) => entry.button))]
      return {
        kind: ATTEMPT_CAUSE_KIND.BUTTON_TIMING,
        button,
        cueButtons: matchedCueButtons.length > 0 ? matchedCueButtons : [button],
        isRelease: trigger === BUTTON_EDGE.RELEASE,
        direction: getStageDirection(report.analysis.matched, stage, drill.goal) ?? '',
        offsetFrames: part.offsetFrames,
      }
    }
    case INPUT_PART.CHORD:
      return { kind: ATTEMPT_CAUSE_KIND.CHORD_SPREAD, buttons: part.inputs, offsetFrames: part.offsetFrames }
    case INPUT_PART.HOLD:
      return { kind: ATTEMPT_CAUSE_KIND.HOLD_LENGTH, input: part.inputs[0] ?? '', offsetFrames: part.offsetFrames }
    case INPUT_PART.STAGE_GAP:
      return { kind: ATTEMPT_CAUSE_KIND.FOLLOW_UP_TIMING, offsetFrames: part.offsetFrames }
    case INPUT_PART.CANCELLED_MOVE: {
      const { frames = 0, minFrames = 0 } = report.analysis.stageTimings[stage]?.cancelledMove ?? {}
      return { kind: ATTEMPT_CAUSE_KIND.LATE_CANCEL, buttons: part.inputs, frames, minFrames }
    }
  }
}

function getDriverCause(driver: GradeDriver, report: InputQualityReport, drill: CauseDrillContext): AttemptCause {
  switch (driver.kind) {
    case GRADE_DRIVER.PART:
      return getPartCause(driver.part, driver.stage, report, drill)
    case GRADE_DRIVER.LENIENCY:
      return {
        kind: ATTEMPT_CAUSE_KIND.USED_LENIENCY,
        leniency: driver.leniency,
        direction: driver.leniency === LENIENCY.EARLY_BUTTON && driver.stage !== undefined
          ? getStageDirection(report.analysis.matched, driver.stage, drill.goal)
          : undefined,
      }
    case GRADE_DRIVER.EARLY_INPUT: {
      const early = getEarlyPresses(report)
      return {
        kind: ATTEMPT_CAUSE_KIND.IGNORED_EARLY_PRESS,
        inputs: early.at(-1)?.inputs ?? [],
        framesEarly: early.map(({ framesEarly }) => framesEarly),
      }
    }
    case GRADE_DRIVER.RETRY:
      return { kind: ATTEMPT_CAUSE_KIND.SUCCEEDED_AFTER_RETRY, failedTries: report.failedTries, firstTryCause: getFirstTryCause(report, drill) }
  }
}

function getSuccessCause({ report }: DrillResult, drill: CauseDrillContext): AttemptCause {
  if (report?.gradeDriver) return getDriverCause(report.gradeDriver, report, drill)
  return { kind: ATTEMPT_CAUSE_KIND.PERFECT, cancelledMoveFrames: report?.analysis.stageTimings.at(-1)?.cancelledMove?.frames }
}

export function toEarlyPressCause({ inputs, framesEarly }: EarlyPress): AttemptCause {
  return { kind: ATTEMPT_CAUSE_KIND.EARLY_PRESS_FAILED, inputs, framesEarly }
}

function findMatchingUnseenInput(cause: AttemptCause, unseenInputs: readonly UnseenInput[]): UnseenInput | undefined {
  if (unseenInputs.length === 0) return undefined
  switch (cause.kind) {
    case ATTEMPT_CAUSE_KIND.MISSING_BUTTON:
      return unseenInputs.filter((unseen) => unseen.inputKind === INPUT_EDGE_KIND.BUTTON && cause.events.some(({ groups, trigger }) => (
        groups.flat().includes(unseen.input) && (trigger === BUTTON_TRIGGER_KIND.RELEASE ? unseen.change === BUTTON_EDGE.RELEASE : unseen.change === BUTTON_EDGE.PRESS)
      ))).at(-1)
    case ATTEMPT_CAUSE_KIND.SKIPPED_DIAGONAL:
      return unseenInputs.filter((unseen) => unseen.inputKind === INPUT_EDGE_KIND.CONTROL && isDirectionStep(unseen.input) && isDiagonalStep(unseen.input)).at(-1)
    case ATTEMPT_CAUSE_KIND.MISSING_DIRECTION:
      return unseenInputs.filter((unseen) => unseen.inputKind === INPUT_EDGE_KIND.CONTROL && unseen.input === cause.step).at(-1)
    case ATTEMPT_CAUSE_KIND.NO_INPUT:
    case ATTEMPT_CAUSE_KIND.INPUT_NOT_COMPLETED:
      return unseenInputs.at(-1)
    default:
      return undefined
  }
}

function getFailureReportCause(
  report: InputQualityReport | undefined,
  drill: CauseDrillContext,
  { isWrongMove = false, command }: Omit<TryOptions, 'subject'> = {},
): AttemptCause {
  if (!report) return { kind: ATTEMPT_CAUSE_KIND.INPUT_NOT_COMPLETED }
  const { analysis, failedTries } = report
  const early = analysis.missed ? undefined : getEarlyPresses(report).at(-1)
  if (early) return toEarlyPressCause(early)
  const subject = isWrongMove && failedTries === 0 ? MISS_SUBJECT.MOVE : MISS_SUBJECT.BUTTON
  const baseCause = getTryCause(analysis, drill, { subject, isWrongMove, command })
  const unseen = findMatchingUnseenInput(baseCause, report.unseenInputs)
  return unseen ? { kind: ATTEMPT_CAUSE_KIND.INPUT_TOO_SHORT, unseen } : baseCause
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
        return { kind: ATTEMPT_CAUSE_KIND.MOVE_PRIORITY_CLASH, moveCommandId, hasExtraButtons }
      }
      return getFailureReportCause(result.report, drill, { isWrongMove: true, command: result.command })
    }
    case ATTEMPT_END_REASON.INPUT_NOT_COMPLETED:
      if (result.usedInputId !== undefined) {
        return { kind: ATTEMPT_CAUSE_KIND.WRONG_CHOSEN_INPUT, usedInputId: result.usedInputId, isButton: drill.buttons.includes(result.usedInputId) }
      }
      return { kind: ATTEMPT_CAUSE_KIND.RULE_REQUIRED_INPUT, underlyingCause: getFailureReportCause(result.report, drill) }
    case ATTEMPT_END_REASON.NOT_FIRST_TRY:
      return {
        kind: ATTEMPT_CAUSE_KIND.RULE_NOT_FIRST_TRY,
        failedTries: result.report?.failedTries ?? 0,
        firstTryCause: getFirstTryCause(result.report, drill),
      }
    case ATTEMPT_END_REASON.GRADE_TOO_LOW: {
      const grade = result.report?.grade
      if (!grade) return { kind: ATTEMPT_CAUSE_KIND.INPUT_NOT_COMPLETED }
      return {
        kind: ATTEMPT_CAUSE_KIND.RULE_GRADE_TOO_LOW,
        grade,
        gradeCause: result.report?.gradeDriver ? getDriverCause(result.report.gradeDriver, result.report, drill) : undefined,
      }
    }
    case ATTEMPT_END_REASON.EARLY_INPUT: {
      const early = result.report && getEarlyPresses(result.report).at(-1)
      return early ? toEarlyPressCause(early) : getFailureReportCause(result.report, drill)
    }
    case ATTEMPT_END_REASON.INCOMPLETE:
      return getFailureReportCause(result.report, drill)
    case ATTEMPT_END_REASON.NO_INPUT: {
      const unseen = result.report?.unseenInputs.at(-1)
      return unseen ? { kind: ATTEMPT_CAUSE_KIND.INPUT_TOO_SHORT, unseen } : { kind: ATTEMPT_CAUSE_KIND.NO_INPUT }
    }
  }
}

function hasEnteredStep(steps: MotionSteps, { directions }: InputBeforeGo): boolean {
  return steps.some(({ region, accepts = [] }) => directions.some((direction) => (
    accepts.includes(direction) || (region !== undefined && isDirectionRegion(region) && isStepInRegion(direction, region))
  )))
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
        entry.kind === MATCHED_INPUT_KIND.HOLD && entry.startTick === beforeGo.heldUntilTick
      )) === true
    }
    case ATTEMPT_CAUSE_KIND.MISSING_DIRECTION: {
      if (cause.progress === DIRECTION_PROGRESS.REPEAT) return beforeGo.directions.some((direction) => direction === cause.step)
      const directions = goal.stages[FIRST_STAGE_INDEX]?.directions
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
