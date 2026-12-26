import type { I18n } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import { BUTTON_EDGE, INPUT_EDGE_KIND, MATCHED_INPUT_KIND, type CommandDescription, type DirectionDescription, type MatchedInput } from '@/engine'
import { NUMPAD_DIRECTION_BY_STEP } from '@/engine/implementations/2d/directions'
import { SEQUENCE_CHECK, type SequenceCheck } from '@/engine/implementations/2d/sequence/checks'
import { BUTTON_TRIGGER_KIND, DIRECTION_PATTERN_KIND } from '@/engine/implementations/2d/sequence/command'
import { LENIENCY, type Leniency } from '@/engine/implementations/2d/sequence/leniency'
import { ATTEMPT_END_REASON } from '@/engine/implementations/game-modes/input-exercise'
import type { FailedTry, MissedCheck, TargetAnalysis } from '@/engine/observers/input-analysis'
import { INPUT_GRADE, type InputQualityReport } from '@/engine/observers/input-quality'
import type { UnseenInput } from '@/engine/observers/input-real-time'
import { formatDuration, formatFrames, formatMilliseconds } from '@/i18n/format'
import type { DirectionNotation } from '@/lib/eddieinput'
import type { CommandNotation } from '@/lib/notation-format'
import type { Drill, DrillResult } from './drill-session'
import { formatChosenButtons, formatChosenInputs } from './exercises'

const FEEDBACK_TONE = {
  SUCCESS: 'success',
  WARNING: 'warning',
  FAILURE: 'failure',
} as const

const EARLY_INPUT_TITLE = msg({ id: 'inputTrainer.feedback.tooEarly' })
const PRESS_AGAIN_HINT = msg({ id: 'inputTrainer.feedback.pressAgain' })
const FIRST_TRY_NUMBER = 1
const EARLY_PRESS_OFFSET_SEPARATOR = ', '

export type DrillFeedback = {
  tone: typeof FEEDBACK_TONE[keyof typeof FEEDBACK_TONE]
  title: string
  details: string[]
}

export type FeedbackContext = {
  i18n: I18n
  notation: CommandNotation
  directionNotation?: DirectionNotation
  drill: Pick<Drill, 'goal' | 'moves' | 'chosenInputs' | 'chosenButtons' | 'cancelledMoveName' | 'buttons' | 'buttonWindowFrames'>
}

function hasOnlyDirections({ stages }: CommandDescription): boolean {
  return stages.every(({ buttons = [] }) => buttons.length === 0)
}

export const GRADE_LABELS = {
  [INPUT_GRADE.PERFECT]: msg({ id: 'inputTrainer.feedback.grade.perfect' }),
  [INPUT_GRADE.NEAR_PERFECT]: msg({ id: 'inputTrainer.feedback.grade.nearPerfect' }),
  [INPUT_GRADE.GOOD]: msg({ id: 'inputTrainer.feedback.grade.good' }),
  [INPUT_GRADE.FAIR]: msg({ id: 'inputTrainer.feedback.grade.fair' }),
}

const MISS_SUBJECT = { BUTTON: 'button', MOVE: 'move' } as const

type MissSubject = typeof MISS_SUBJECT[keyof typeof MISS_SUBJECT]
type MissDescriber = (miss: MissedCheck, i18n: I18n, subject: MissSubject, goal: string) => string

function formatMissOffset({ actual, allowed }: MissedCheck, i18n: I18n): string {
  return formatFrames(i18n, Math.abs(actual - allowed))
}

const MISS_DESCRIBERS: Readonly<Record<string, MissDescriber>> = {
  [SEQUENCE_CHECK.BUTTON_WINDOW]: (miss, i18n, subject, goal) => {
    const duration = formatMissOffset(miss, i18n)
    const isLate = miss.actual > miss.allowed
    if (subject === MISS_SUBJECT.MOVE) return isLate ? i18n.t('inputTrainer.feedback.inputTooLateForGoal', { duration, goal }) : i18n.t('inputTrainer.feedback.inputTooEarlyForGoal', { duration, goal })
    return isLate ? i18n.t('inputTrainer.feedback.buttonTooLateForGoal', { duration, goal }) : i18n.t('inputTrainer.feedback.buttonTooEarlyForGoal', { duration, goal })
  },
  [SEQUENCE_CHECK.CANCEL_WINDOW]: ({ actual, allowed }, i18n) => i18n.t('inputTrainer.feedback.directionAfterButton', { duration: formatFrames(i18n, actual), allowed }),
  [SEQUENCE_CHECK.CHARGE_TO_BUTTON]: ({ actual, allowed }, i18n) => i18n.t('inputTrainer.feedback.buttonAfterCharge', { duration: formatFrames(i18n, actual), allowed }),
  [SEQUENCE_CHECK.CHORD_WINDOW]: ({ actual, allowed }, i18n) => i18n.t('inputTrainer.feedback.buttonsApart', { duration: formatFrames(i18n, actual), allowed }),
  [SEQUENCE_CHECK.DIRECTION_STEP_GAP]: ({ actual, allowed }, i18n) => i18n.t('inputTrainer.feedback.motionStepTooSlow', { duration: formatFrames(i18n, actual), allowed }),
  [SEQUENCE_CHECK.DOUBLE_TAP]: ({ actual, allowed }, i18n) => i18n.t('inputTrainer.feedback.firstTapTooLong', { duration: formatFrames(i18n, actual), allowed }),
  [SEQUENCE_CHECK.DOUBLE_TAP_DIRECTION]: (_miss, i18n) => i18n.t('inputTrainer.feedback.onlyNeutralBetweenTaps'),
  [SEQUENCE_CHECK.HELD_BUTTONS]: (_miss, i18n) => i18n.t('inputTrainer.feedback.buttonReleasedTooEarly'),
  [SEQUENCE_CHECK.HOLD_DURATIONS]: (miss, i18n) => {
    const duration = formatFrames(i18n, miss.actual)
    const difference = formatMissOffset(miss, i18n)
    return miss.actual > miss.allowed ? i18n.t('inputTrainer.feedback.holdTooLong', { duration, difference }) : i18n.t('inputTrainer.feedback.holdTooShort', { duration, difference })
  },
  [SEQUENCE_CHECK.TURN_DURATION]: ({ actual, allowed }, i18n) => i18n.t('inputTrainer.feedback.motionTooSlow', { duration: formatFrames(i18n, actual), allowed }),
  [SEQUENCE_CHECK.STAGE_GAPS]: (miss, i18n) => {
    const duration = formatMissOffset(miss, i18n)
    return miss.actual > miss.allowed ? i18n.t('inputTrainer.feedback.followUpTooLate', { duration }) : i18n.t('inputTrainer.feedback.followUpTooEarly', { duration })
  },
  [LENIENCY.SKIPPED_DIAGONAL]: (_miss, i18n) => i18n.t('inputTrainer.feedback.skippedDiagonal'),
  [LENIENCY.EARLY_BUTTON]: (_miss, i18n) => i18n.t('inputTrainer.feedback.buttonBeforeLastDirection'),
  [LENIENCY.NEGATIVE_EDGE]: (_miss, i18n) => i18n.t('inputTrainer.feedback.releaseNotCounted'),
} satisfies Record<SequenceCheck | Leniency, MissDescriber>

function getPart(entry: MatchedInput): string {
  if (entry.kind === MATCHED_INPUT_KIND.BUTTON) return entry.button
  return entry.kind === MATCHED_INPUT_KIND.DIRECTION ? entry.step : entry.input
}

type EarlyPress = { tick: number; inputs: readonly string[]; framesEarly: number }

export function getEarlyPresses({ analysis }: InputQualityReport): EarlyPress[] {
  return (analysis.earlyInputs ?? []).map(({ inputs, framesEarly }) => ({
    tick: Math.max(...inputs.map((entry) => entry.kind === MATCHED_INPUT_KIND.HOLD ? entry.startTick : entry.tick)),
    inputs: inputs.map((entry) => getPart(entry)),
    framesEarly,
  }))
}

function describeWorkedPress(report: InputQualityReport, { notation, i18n }: FeedbackContext): string | undefined {
  const early = getEarlyPresses(report)
  const last = early.at(-1)
  if (!last) return undefined
  const button = notation.formatPart(...last.inputs)
  if (early.length === 1) return i18n.t('inputTrainer.feedback.secondPressWorked', { button, duration: formatFrames(i18n, last.framesEarly) })
  return i18n.t('inputTrainer.feedback.lastPressWorked', { button, count: early.length, frames: early.map(({ framesEarly }) => framesEarly).join(EARLY_PRESS_OFFSET_SEPARATOR) })
}

type DirectionSteps = NonNullable<DirectionDescription['steps']>
type ButtonEvents = NonNullable<CommandDescription['stages'][number]['buttons']>

const MISSING_INPUT_KIND = {
  SHORT_HOLD: 'short-hold',
  DIRECTION: 'direction',
  MOTION: 'motion',
  EARLY_BUTTON: 'early-button',
  BUTTON: 'button',
} as const

const DIRECTION_PROGRESS = {
  START: 'start',
  CONTINUE: 'continue',
  REPEAT: 'repeat',
} as const

type MissingInput =
  | { kind: typeof MISSING_INPUT_KIND.SHORT_HOLD; input: string; held: number; required: number }
  | { kind: typeof MISSING_INPUT_KIND.DIRECTION; step: string; progress: typeof DIRECTION_PROGRESS[keyof typeof DIRECTION_PROGRESS] }
  | { kind: typeof MISSING_INPUT_KIND.MOTION; input: string; button?: string }
  | { kind: typeof MISSING_INPUT_KIND.EARLY_BUTTON; button: string; step: string }
  | { kind: typeof MISSING_INPUT_KIND.BUTTON; events: ButtonEvents; afterMotion: boolean; isWrongMove: boolean }

function getStepOptions({ steps, alternatives = [] }: DirectionDescription): DirectionSteps[] {
  return steps ? [steps] : alternatives.flatMap((alternative) => getStepOptions(alternative))
}

function countEnteredSteps(steps: DirectionSteps, matched: readonly MatchedInput[]): number {
  const last = matched.at(-1)
  if (!last) return 0
  const reached = steps.flatMap(({ region, accepts = [] }, index) => region === getPart(last) || accepts.includes(getPart(last)) ? [index + 1] : [])
  return reached.find((count) => count >= matched.length) ?? reached.at(-1) ?? 0
}

function getShortHold(steps: DirectionSteps, matched: readonly MatchedInput[]): MissingInput | undefined {
  for (const hold of matched) {
    if (hold.kind !== MATCHED_INPUT_KIND.HOLD) continue
    const required = steps.find(({ region, accepts = [], minHoldFrames }) => (
      minHoldFrames !== undefined && (region === hold.input || accepts.includes(hold.input))
    ))?.minHoldFrames
    if (required !== undefined && hold.heldFrames < required) {
      return { kind: MISSING_INPUT_KIND.SHORT_HOLD, input: hold.input, held: hold.heldFrames, required }
    }
  }
  return undefined
}

function isDirectionEntry(entry: MatchedInput): boolean {
  return entry.kind === MATCHED_INPUT_KIND.DIRECTION || (entry.kind === MATCHED_INPUT_KIND.HOLD && entry.inputKind === MATCHED_INPUT_KIND.DIRECTION)
}

function getProgress(options: readonly DirectionSteps[], matched: readonly MatchedInput[]): { steps: DirectionSteps; entered: number } {
  const [written = []] = options
  if (options.length === 1) return { steps: written, entered: countEnteredSteps(written, matched) }
  return options
    .map((steps) => ({ steps, entered: countEnteredSteps(steps, matched) }))
    .reduce((best, option) => option.entered > best.entered ? option : best, { steps: [], entered: 0 })
}

function getMissingInput({ stage, matched: allMatched, directionsComplete }: FailedTry, { notation, drill }: FeedbackContext, isWrongMove: boolean): MissingInput | undefined {
  const { directions, buttons = [] } = drill.goal.stages[stage] ?? {}
  const matched = allMatched.filter((entry) => entry.stage === stage && isDirectionEntry(entry))
  const options = directions ? getStepOptions(directions) : []
  const shortHold = getShortHold(options.flat(), matched)
  if (shortHold) return shortHold
  if (buttons.length > 0 && (!directions || directionsComplete)) {
    return { kind: MISSING_INPUT_KIND.BUTTON, events: buttons, afterMotion: directions !== undefined, isWrongMove }
  }
  if (!directions) return undefined
  const { steps, entered } = getProgress(options, matched)
  const next = steps[entered]
  const step = next?.region ?? next?.accepts?.[0]
  const presses = allMatched.flatMap((entry) => entry.stage === stage && entry.kind === MATCHED_INPUT_KIND.BUTTON && entry.trigger === BUTTON_EDGE.PRESS ? [entry.button] : [])
  const button = presses.at(-1)
  if (step === undefined) return { kind: MISSING_INPUT_KIND.MOTION, input: notation.formatCommand({ stages: [{ directions }] }), button }
  // A cancel expects the button before the last direction.
  const canBeEarly = drill.cancelledMoveName === undefined
  if (canBeEarly && button !== undefined && entered > 0 && entered === steps.length - 1) return { kind: MISSING_INPUT_KIND.EARLY_BUTTON, button, step }
  const previous = drill.goal.stages[stage - 1]?.directions
  const isSecondTap = directions.pattern === DIRECTION_PATTERN_KIND.TAP && previous?.pattern === DIRECTION_PATTERN_KIND.TAP
  const lastStep = isSecondTap ? previous.steps?.[0] : steps[entered - 1]
  if (lastStep?.accepts?.includes(step)) return { kind: MISSING_INPUT_KIND.DIRECTION, step, progress: DIRECTION_PROGRESS.REPEAT }
  return { kind: MISSING_INPUT_KIND.DIRECTION, step, progress: entered === 0 && stage === 0 ? DIRECTION_PROGRESS.START : DIRECTION_PROGRESS.CONTINUE }
}

function directionName(step: string, { notation, directionNotation, i18n }: FeedbackContext): string | undefined {
  const digit = NUMPAD_DIRECTION_BY_STEP.get(step)
  const label = directionNotation?.directions.find(({ id }) => id === digit)?.label
  return label === undefined ? undefined : i18n.t('inputTrainer.feedback.directionWithNotation', { label: label.toLowerCase(), notation: notation.formatPart(step) })
}

function describeMissingInput(input: MissingInput, context: FeedbackContext): string {
  const { notation, i18n } = context
  switch (input.kind) {
    case MISSING_INPUT_KIND.SHORT_HOLD: {
      const direction = directionName(input.input, context) ?? notation.formatPart(input.input)
      return i18n.t('inputTrainer.feedback.chargeTooShort', { direction, duration: formatFrames(i18n, input.held), required: formatFrames(i18n, input.required) })
    }
    case MISSING_INPUT_KIND.DIRECTION: {
      const name = directionName(input.step, context)
      if (input.progress === DIRECTION_PROGRESS.REPEAT) return i18n.t('inputTrainer.feedback.tapAgain', { direction: name ?? notation.formatPart(input.step) })
      if (name === undefined) return i18n.t('inputTrainer.feedback.missingDirection', { direction: notation.formatPart(input.step) })
      return input.progress === DIRECTION_PROGRESS.START ? i18n.t('inputTrainer.feedback.startWithDirection', { direction: name }) : i18n.t('inputTrainer.feedback.continueWithDirection', { direction: name })
    }
    case MISSING_INPUT_KIND.MOTION: {
      const motion = input.input
      if (input.button === undefined) return i18n.t('inputTrainer.feedback.completeMotion', { motion })
      return i18n.t('inputTrainer.feedback.completeMotionBeforeButton', { motion, button: notation.formatPart(input.button) })
    }
    case MISSING_INPUT_KIND.EARLY_BUTTON: {
      const button = notation.formatPart(input.button)
      const direction = directionName(input.step, context) ?? notation.formatPart(input.step)
      return i18n.t('inputTrainer.feedback.buttonBeforeDirection', { button, direction })
    }
    case MISSING_INPUT_KIND.BUTTON: {
      const buttons = notation.formatCommand({ stages: [{ buttons: input.events }] })
      if (input.events.some(({ trigger }) => trigger !== BUTTON_TRIGGER_KIND.PRESS)) return i18n.t('inputTrainer.feedback.nextInput', { buttons })
      if (input.events.some(({ groups }) => groups.some((group) => group.length > 1))) return i18n.t('inputTrainer.feedback.pressButtonsTogether', { buttons })
      if (!input.afterMotion) return i18n.t('inputTrainer.feedback.pressButtonsNext', { buttons })
      return input.isWrongMove ? i18n.t('inputTrainer.feedback.pressButtonsAfterMotion', { buttons }) : i18n.t('inputTrainer.feedback.noButtonAfterMotion')
    }
  }
}

function describeMiss(miss: MissedCheck, subject: MissSubject, { notation, i18n, drill: { goal } }: FeedbackContext): string | undefined {
  if (hasOnlyDirections(goal) && miss.check === SEQUENCE_CHECK.STAGE_GAPS) {
    return i18n.t('inputTrainer.feedback.tapsApart', { duration: formatFrames(i18n, miss.actual), allowed: miss.allowed })
  }
  return MISS_DESCRIBERS[miss.check]?.(miss, i18n, subject, notation.formatCommand(goal))
}

function describeTry(failedTry: FailedTry, subject: MissSubject, context: FeedbackContext, isWrongMove = false): string {
  const miss = failedTry.missed?.at(-1)
  const describedMiss = miss && describeMiss(miss, subject, context)
  if (describedMiss) return describedMiss
  const missing = getMissingInput(failedTry, context, isWrongMove)
  return missing ? describeMissingInput(missing, context) : context.i18n.t('inputTrainer.feedback.inputNotCompleted')
}

function describeTries({ earlierTries = [] }: TargetAnalysis, latest: string, context: FeedbackContext, completed = false): string[] {
  const { i18n } = context
  if (earlierTries.length === 0) return [latest]
  const number = earlierTries.length + FIRST_TRY_NUMBER
  return [
    ...earlierTries.map((failedTry, index) => i18n.t('inputTrainer.feedback.failedTry', { number: index + FIRST_TRY_NUMBER, text: describeTry(failedTry, MISS_SUBJECT.BUTTON, context) })),
    completed ? i18n.t('inputTrainer.feedback.successfulTry', { number, text: latest }) : i18n.t('inputTrainer.feedback.failedTry', { number, text: latest }),
  ]
}

function describeUnseenInput(unseen: UnseenInput, { notation, i18n }: FeedbackContext): string {
  const input = notation.formatPart(unseen.input)
  const duration = formatMilliseconds(i18n, unseen.durationMs)
  if (unseen.inputKind === INPUT_EDGE_KIND.CONTROL) return i18n.t('inputTrainer.feedback.holdMissed', { input, duration })
  return unseen.change === BUTTON_EDGE.PRESS
    ? i18n.t('inputTrainer.feedback.pressMissed', { input, duration })
    : i18n.t('inputTrainer.feedback.releaseMissed', { input, duration })
}

function getMissedTap({ unseenInputs, analysis }: InputQualityReport): UnseenInput | undefined {
  const tap = unseenInputs.filter((unseen) => unseen.inputKind === INPUT_EDGE_KIND.BUTTON && unseen.change === BUTTON_EDGE.PRESS).at(-1)
  const hasLaterButton = tap && analysis.matched.some((entry) => entry.kind === MATCHED_INPUT_KIND.BUTTON && entry.tick > tap.tick)
  return hasLaterButton ? undefined : tap
}

function describeEarlyPress({ inputs, framesEarly }: EarlyPress, { notation, i18n }: FeedbackContext): string {
  return i18n.t('inputTrainer.feedback.buttonTooEarly', { button: notation.formatPart(...inputs), duration: formatFrames(i18n, framesEarly) })
}

function describeFailure(report: InputQualityReport | undefined, subject: MissSubject, context: FeedbackContext, isWrongMove = false): string[] {
  if (!report) return []
  const unseen = report.unseenInputs.map((input) => describeUnseenInput(input, context))
  const { analysis } = report
  const { earlierTries = [] } = analysis
  const early = analysis.missed ? undefined : getEarlyPresses(report).at(-1)
  const earlyText = early && describeEarlyPress(early, context)
  const cause = earlyText ?? describeTry(analysis, earlierTries.length > 0 ? MISS_SUBJECT.BUTTON : subject, context, isWrongMove)
  return [...describeTries(analysis, cause, context), ...unseen]
}

function describeDuration({ frames, report }: DrillResult, { i18n }: FeedbackContext): string {
  return formatDuration(i18n, report?.durationFrames ?? frames, report?.durationMs)
}

function describeUsedInput(usedInputId: string, { notation, i18n, drill: { buttons, chosenInputs, chosenButtons } }: FeedbackContext): string {
  const isButton = buttons.includes(usedInputId)
  const used = isButton ? notation.formatPart(usedInputId) : notation.formatInput(usedInputId)
  const counted = isButton ? formatChosenButtons(chosenButtons, notation, i18n) : formatChosenInputs(chosenInputs, notation, i18n)
  return i18n.t('inputTrainer.feedback.wrongInput', { used, counted })
}

type ReasonDescriber = (result: DrillResult, context: FeedbackContext) => Pick<DrillFeedback, 'title' | 'details'>

const FAILURE_DESCRIPTIONS: Readonly<Record<Exclude<DrillResult['reason'], typeof ATTEMPT_END_REASON.SUCCESS>, ReasonDescriber>> = {
  [ATTEMPT_END_REASON.WRONG_MOVE]: ({ command, report }, context) => {
    const { notation, drill, i18n } = context
    const move = command && drill.moves.get(command.commandId)
    const name = move && notation.formatCommand(move)
    const goal = notation.formatCommand(drill.goal)
    const priority = name === undefined
      ? i18n.t('inputTrainer.feedback.otherMoveHasPriority', { goal })
      : i18n.t('inputTrainer.feedback.namedMoveHasPriority', { goal, move: name })
    const details = report?.analysis.completed
      ? describeTries(report.analysis, priority, context)
      : describeFailure(report, MISS_SUBJECT.MOVE, context, true)
    return { title: name === undefined ? i18n.t('inputTrainer.feedback.gotOtherMove') : i18n.t('inputTrainer.feedback.gotNamedMove', { move: name }), details }
  },
  [ATTEMPT_END_REASON.INPUT_NOT_COMPLETED]: ({ report, usedInputId }, context) => {
    const details = usedInputId === undefined
      ? describeFailure(report, MISS_SUBJECT.BUTTON, context)
      : [describeUsedInput(usedInputId, context)]
    return { title: context.i18n.t('inputTrainer.feedback.notRequiredInput'), details }
  },
  [ATTEMPT_END_REASON.NOT_FIRST_TRY]: (result, context) => ({
    title: context.i18n.t('inputTrainer.feedback.notFirstTry'), details: result.report ? describeTries(result.report.analysis, describeDuration(result, context), context, true) : [],
  }),
  [ATTEMPT_END_REASON.GRADE_TOO_LOW]: ({ report }, { i18n }) => ({
    title: i18n.t('inputTrainer.feedback.notCleanEnough'), details: report?.grade ? [i18n.t('inputTrainer.feedback.gradeTooLow', { grade: i18n.t(GRADE_LABELS[report.grade]) })] : [],
  }),
  [ATTEMPT_END_REASON.EARLY_INPUT]: ({ report }, context) => ({
    title: context.i18n.t(EARLY_INPUT_TITLE), details: describeFailure(report, MISS_SUBJECT.BUTTON, context),
  }),
  [ATTEMPT_END_REASON.INCOMPLETE]: ({ report }, context) => ({
    title: context.i18n.t('inputTrainer.feedback.timeRanOut'), details: describeFailure(report, MISS_SUBJECT.BUTTON, context),
  }),
  [ATTEMPT_END_REASON.NO_INPUT]: (_result, { i18n }) => ({ title: i18n.t('inputTrainer.feedback.noInput'), details: [] }),
}

function describeCancelledMove({ analysis }: InputQualityReport, { i18n, drill: { cancelledMoveName } }: FeedbackContext): string | undefined {
  const move = analysis.stageTimings.at(-1)?.cancelledMove
  if (!move || cancelledMoveName === undefined) return undefined
  const { frames, minFrames } = move
  const duration = formatFrames(i18n, frames)
  return frames === minFrames
    ? i18n.t('inputTrainer.feedback.shortestLength', { move: cancelledMoveName, duration })
    : i18n.t('inputTrainer.feedback.lengthAboveShortest', { move: cancelledMoveName, duration, minFrames })
}

export function getAttemptFeedback(result: DrillResult, context: FeedbackContext): DrillFeedback {
  const { i18n } = context
  if (result.reason !== ATTEMPT_END_REASON.SUCCESS) {
    const { title, details } = FAILURE_DESCRIPTIONS[result.reason](result, context)
    const early = result.beganBeforeGo ? [i18n.t('inputTrainer.feedback.startedBeforeGo')] : []
    const fallback = result.reason === ATTEMPT_END_REASON.NO_INPUT ? [] : [i18n.t('inputTrainer.feedback.neededGoal', { goal: context.notation.formatCommand(context.drill.goal) })]
    return { tone: FEEDBACK_TONE.FAILURE, title, details: [...early, ...(details.length > 0 ? details : fallback)] }
  }
  const { report } = result
  const warning = report && describeWorkedPress(report, context)
  const cancelledMove = report && describeCancelledMove(report, context)
  const duration = describeDuration(result, context)
  return {
    tone: warning === undefined ? FEEDBACK_TONE.SUCCESS : FEEDBACK_TONE.WARNING,
    title: report?.grade ? i18n.t(GRADE_LABELS[report.grade]) : i18n.t('inputTrainer.feedback.success'),
    details: [
      ...(warning === undefined ? [] : [warning]),
      ...(cancelledMove === undefined ? [] : [cancelledMove]),
      ...(report ? describeTries(report.analysis, duration, context, true) : [duration]),
    ],
  }
}

export function getLiveFeedback(report: InputQualityReport | undefined, context: FeedbackContext): DrillFeedback | undefined {
  if (!report || report.completed) return undefined
  const { i18n } = context
  const early = getEarlyPresses(report).at(-1)
  if (early) {
    const text = describeEarlyPress(early, context)
    return { tone: FEEDBACK_TONE.WARNING, title: i18n.t(EARLY_INPUT_TITLE), details: [`${text} ${i18n.t(PRESS_AGAIN_HINT)}`] }
  }
  const missedTap = getMissedTap(report)
  if (missedTap) return { tone: FEEDBACK_TONE.WARNING, title: i18n.t('inputTrainer.feedback.tooShort'), details: [`${describeUnseenInput(missedTap, context)} ${i18n.t(PRESS_AGAIN_HINT)}`] }
  const miss = hasOnlyDirections(context.drill.goal) ? report.analysis.missed?.at(-1) : undefined
  const missText = miss && describeMiss(miss, MISS_SUBJECT.MOVE, context)
  return missText === undefined ? undefined : { tone: FEEDBACK_TONE.WARNING, title: i18n.t('inputTrainer.feedback.tryAgain'), details: [missText] }
}
