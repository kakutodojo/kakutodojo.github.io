import { BUTTON_EDGE, INPUT_EDGE_KIND, MATCHED_INPUT_KIND, type CommandDescription, type DirectionDescription, type MatchedInput } from '@/engine'
import { NUMPAD_DIRECTION_BY_STEP } from '@/engine/implementations/2d/directions'
import { SEQUENCE_CHECK, type SequenceCheck } from '@/engine/implementations/2d/sequence/checks'
import { BUTTON_TRIGGER_KIND, DIRECTION_PATTERN_KIND } from '@/engine/implementations/2d/sequence/command'
import { LENIENCY, type Leniency } from '@/engine/implementations/2d/sequence/leniency'
import { ATTEMPT_END_REASON } from '@/engine/implementations/game-modes/input-exercise'
import type { FailedTry, MissedCheck, TargetAnalysis } from '@/engine/observers/input-analysis'
import { INPUT_GRADE, type InputQualityReport } from '@/engine/observers/input-quality'
import type { UnseenInput } from '@/engine/observers/input-real-time'
import type { DirectionNotation } from '@/lib/eddieinput'
import type { CommandNotation } from '@/lib/notation-format'
import type { Drill, DrillResult } from './drill-session'
import { DRILL_GO_LABEL, formatChosenButtons, formatChosenInputs } from './exercises'

const FEEDBACK_TONE = {
  SUCCESS: 'success',
  WARNING: 'warning',
  FAILURE: 'failure',
} as const

export type DrillFeedback = {
  tone: typeof FEEDBACK_TONE[keyof typeof FEEDBACK_TONE]
  title: string
  details: string[]
}

export const GRADE_LABELS: Readonly<Record<NonNullable<InputQualityReport['grade']>, string>> = {
  [INPUT_GRADE.PERFECT]: 'Perfect',
  [INPUT_GRADE.NEAR_PERFECT]: 'Near-perfect',
  [INPUT_GRADE.GOOD]: 'Good',
  [INPUT_GRADE.FAIR]: 'Fair',
}

export type FeedbackContext = {
  notation: CommandNotation
  directionNotation?: DirectionNotation
  drill: Pick<Drill, 'goal' | 'moves' | 'chosenInputs' | 'chosenButtons' | 'cancelledMoveName' | 'buttons' | 'buttonWindowFrames'>
}

export function formatFrames(frames: number): string {
  return `${frames} ${Math.abs(frames) === 1 ? 'frame' : 'frames'}`
}

export function formatMilliseconds(milliseconds: number): string {
  return `${Math.round(milliseconds)} ms`
}

export function formatDuration(frames: number, milliseconds: number | undefined): string {
  return milliseconds === undefined ? formatFrames(frames) : `${formatFrames(frames)} · ${formatMilliseconds(milliseconds)}`
}

function describeOffset({ actual, allowed }: MissedCheck): string {
  return `${formatFrames(Math.abs(actual - allowed))} too ${actual > allowed ? 'late' : 'early'}`
}

function hasOnlyDirections({ stages }: CommandDescription): boolean {
  return stages.every(({ buttons = [] }) => buttons.length === 0)
}

type MissDescriber = (miss: MissedCheck, subject: string, goal: string) => string

const MISS_DESCRIPTIONS: Readonly<Record<string, MissDescriber>> = {
  [SEQUENCE_CHECK.BUTTON_WINDOW]: (miss, subject, goal) => `${subject} came ${describeOffset(miss)} for ${goal}.`,
  [SEQUENCE_CHECK.CANCEL_WINDOW]: ({ actual, allowed }) => `The last direction came ${formatFrames(actual)} after the button. The game allows ${allowed}.`,
  [SEQUENCE_CHECK.CHARGE_TO_BUTTON]: ({ actual, allowed }) => `The button came ${formatFrames(actual)} after the charge ended. The game allows ${allowed}.`,
  [SEQUENCE_CHECK.CHORD_WINDOW]: ({ actual, allowed }) => `The buttons came ${formatFrames(actual)} apart. The game allows ${allowed}.`,
  [SEQUENCE_CHECK.DIRECTION_STEP_GAP]: ({ actual, allowed }) => `The motion took ${formatFrames(actual)} between two directions. The game allows ${allowed}.`,
  [SEQUENCE_CHECK.DOUBLE_TAP]: ({ actual, allowed }) => `The first tap, or the neutral after it, lasted ${formatFrames(actual)}. The game allows ${allowed}.`,
  [SEQUENCE_CHECK.DOUBLE_TAP_DIRECTION]: () => 'Only neutral may come before and between the taps.',
  [SEQUENCE_CHECK.HELD_BUTTONS]: () => 'The button was let go too early.',
  [SEQUENCE_CHECK.HOLD_DURATIONS]: ({ actual, allowed }) => (
    `The hold lasted ${formatFrames(actual)}, which is ${formatFrames(Math.abs(actual - allowed))} too ${actual > allowed ? 'long' : 'short'}.`
  ),
  [SEQUENCE_CHECK.TURN_DURATION]: ({ actual, allowed }) => `After its first direction, the motion took ${formatFrames(actual)}. The game allows ${allowed}.`,
  [SEQUENCE_CHECK.STAGE_GAPS]: (miss) => `The follow-up came ${describeOffset(miss)}.`,
  [LENIENCY.SKIPPED_DIAGONAL]: () => 'The motion skipped a diagonal, and this input needs it.',
  [LENIENCY.EARLY_BUTTON]: () => 'The button came before the last direction, and the game does not allow that.',
  [LENIENCY.NEGATIVE_EDGE]: () => 'The game does not count letting go of a button as a press.',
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

function describeWorkedPress(report: InputQualityReport, notation: CommandNotation): string | undefined {
  const early = getEarlyPresses(report)
  const last = early.at(-1)
  if (!last) return undefined
  const button = notation.formatPart(...last.inputs)
  if (early.length === 1) return `The second ${button} worked. The first came ${formatFrames(last.framesEarly)} too early and was ignored.`
  const offsets = early.map(({ framesEarly }) => framesEarly).join(', ')
  return `The last ${button} worked. ${early.length} earlier presses were ignored: ${offsets} frames too early.`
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

function directionName(step: string, { notation, directionNotation }: FeedbackContext): string | undefined {
  const digit = NUMPAD_DIRECTION_BY_STEP.get(step)
  const label = directionNotation?.directions.find(({ id }) => id === digit)?.label
  return label === undefined ? undefined : `${label.toLowerCase()} (${notation.formatPart(step)})`
}

function describeMissingInput(input: MissingInput, context: FeedbackContext): string {
  const { notation } = context
  switch (input.kind) {
    case MISSING_INPUT_KIND.SHORT_HOLD: {
      const direction = directionName(input.input, context) ?? notation.formatPart(input.input)
      return `You held ${direction} for ${formatFrames(input.held)}. Hold it for at least ${formatFrames(input.required)}.`
    }
    case MISSING_INPUT_KIND.DIRECTION: {
      const name = directionName(input.step, context)
      if (input.progress === DIRECTION_PROGRESS.REPEAT) return `Tap ${name ?? notation.formatPart(input.step)} again.`
      if (name === undefined) return `The motion was missing ${notation.formatPart(input.step)}.`
      return `${input.progress === DIRECTION_PROGRESS.START ? 'Start with' : 'Continue with'} ${name}.`
    }
    case MISSING_INPUT_KIND.MOTION:
      return input.button === undefined ? `Complete the ${input.input} motion.` : `Complete the ${input.input} motion before pressing ${notation.formatPart(input.button)}.`
    case MISSING_INPUT_KIND.EARLY_BUTTON: {
      const button = notation.formatPart(input.button)
      const direction = directionName(input.step, context) ?? notation.formatPart(input.step)
      return `${button} came before ${direction}. Press it as you reach that direction.`
    }
    case MISSING_INPUT_KIND.BUTTON: {
      const buttons = notation.formatCommand({ stages: [{ buttons: input.events }] })
      if (input.events.some(({ trigger }) => trigger !== BUTTON_TRIGGER_KIND.PRESS)) return `The next input is ${buttons}.`
      if (input.events.some(({ groups }) => groups.some((group) => group.length > 1))) return `Press the required buttons together (${buttons}).`
      if (!input.afterMotion) return `Press ${buttons} next.`
      return input.isWrongMove ? `Press ${buttons} after the motion.` : 'No button came after the motion.'
    }
  }
}

function describeMiss(miss: MissedCheck, subject: string, { notation, drill: { goal } }: FeedbackContext): string | undefined {
  if (hasOnlyDirections(goal) && miss.check === SEQUENCE_CHECK.STAGE_GAPS) return `The taps were ${formatFrames(miss.actual)} apart. The game allows ${miss.allowed}.`
  return MISS_DESCRIPTIONS[miss.check]?.(miss, subject, notation.formatCommand(goal))
}

const BUTTON_SUBJECT = 'The button'

function describeTry(failedTry: FailedTry, subject: string, context: FeedbackContext, isWrongMove = false): string {
  const miss = failedTry.missed?.at(-1)
  const describedMiss = miss && describeMiss(miss, subject, context)
  if (describedMiss) return describedMiss
  const missing = getMissingInput(failedTry, context, isWrongMove)
  return missing ? describeMissingInput(missing, context) : 'The required input was not completed.'
}

function describeTries({ earlierTries = [] }: TargetAnalysis, latest: string, context: FeedbackContext, completed = false): string[] {
  if (earlierTries.length === 0) return [latest]
  return [
    ...earlierTries.map((failedTry, index) => `Try ${index + 1}: ${describeTry(failedTry, BUTTON_SUBJECT, context)}`),
    `Try ${earlierTries.length + 1}${completed ? ' worked' : ''}: ${latest}`,
  ]
}

function describeUnseenInput(unseen: UnseenInput, notation: CommandNotation): string {
  const part = notation.formatPart(unseen.input)
  const duration = formatMilliseconds(unseen.durationMs)
  if (unseen.inputKind === INPUT_EDGE_KIND.CONTROL) return `You held ${part} for only ${duration}, so the game missed it.`
  return unseen.change === BUTTON_EDGE.PRESS
    ? `You pressed ${part} for only ${duration}, so the game missed it.`
    : `You let go of ${part} for only ${duration}, so the game saw one long press.`
}

function getMissedTap({ unseenInputs, analysis }: InputQualityReport): UnseenInput | undefined {
  const tap = unseenInputs.filter((unseen) => unseen.inputKind === INPUT_EDGE_KIND.BUTTON && unseen.change === BUTTON_EDGE.PRESS).at(-1)
  const hasLaterButton = tap && analysis.matched.some((entry) => entry.kind === MATCHED_INPUT_KIND.BUTTON && entry.tick > tap.tick)
  return hasLaterButton ? undefined : tap
}

function describeFailure(report: InputQualityReport | undefined, subject: string, context: FeedbackContext, isWrongMove = false): string[] {
  if (!report) return []
  const { notation } = context
  const unseen = report.unseenInputs.map((input) => describeUnseenInput(input, notation))
  const { analysis } = report
  const { earlierTries = [] } = analysis
  const early = analysis.missed ? undefined : getEarlyPresses(report).at(-1)
  const earlyText = early && `${notation.formatPart(...early.inputs)} came ${formatFrames(early.framesEarly)} too early.`
  const cause = earlyText ?? describeTry(analysis, earlierTries.length > 0 ? BUTTON_SUBJECT : subject, context, isWrongMove)
  return [...describeTries(analysis, cause, context), ...unseen]
}

function describeDuration({ frames, report }: DrillResult): string {
  return formatDuration(report?.durationFrames ?? frames, report?.durationMs)
}

function describeUsedInput(usedInputId: string, { notation, drill: { buttons, chosenInputs, chosenButtons } }: FeedbackContext): string {
  const isButton = buttons.includes(usedInputId)
  const used = isButton ? notation.formatPart(usedInputId) : notation.formatInput(usedInputId)
  const counted = isButton ? formatChosenButtons(chosenButtons, notation) : formatChosenInputs(chosenInputs, notation)
  return `The move came out with ${used}. This drill counts only ${counted}.`
}

type ReasonDescriber = (result: DrillResult, context: FeedbackContext) => Pick<DrillFeedback, 'title' | 'details'>

const FAILURE_DESCRIPTIONS: Readonly<Record<Exclude<DrillResult['reason'], typeof ATTEMPT_END_REASON.SUCCESS>, ReasonDescriber>> = {
  [ATTEMPT_END_REASON.WRONG_MOVE]: ({ command, report }, context) => {
    const move = command && context.drill.moves.get(command.commandId)
    const name = move ? context.notation.formatCommand(move) : 'another move'
    const details = report?.analysis.completed
      ? describeTries(report.analysis, `Your input also contained ${context.notation.formatCommand(context.drill.goal)}, but ${name} has priority.`, context)
      : describeFailure(report, 'It', context, true)
    return { title: `You got ${name}`, details }
  },
  [ATTEMPT_END_REASON.INPUT_NOT_COMPLETED]: ({ report, usedInputId }, context) => {
    const details = usedInputId === undefined
      ? describeFailure(report, BUTTON_SUBJECT, context)
      : [describeUsedInput(usedInputId, context)]
    return { title: 'Not the required input', details }
  },
  [ATTEMPT_END_REASON.NOT_FIRST_TRY]: (result, context) => ({
    title: 'Not on the first try', details: result.report ? describeTries(result.report.analysis, describeDuration(result), context, true) : [],
  }),
  [ATTEMPT_END_REASON.GRADE_TOO_LOW]: ({ report }) => ({
    title: 'Not clean enough', details: report?.grade ? [`The move came out with the grade “${GRADE_LABELS[report.grade]}”.`] : [],
  }),
  [ATTEMPT_END_REASON.EARLY_INPUT]: ({ report }, context) => ({ title: 'Too early', details: describeFailure(report, BUTTON_SUBJECT, context) }),
  [ATTEMPT_END_REASON.INCOMPLETE]: ({ report }, context) => ({ title: 'Time ran out', details: describeFailure(report, BUTTON_SUBJECT, context) }),
  [ATTEMPT_END_REASON.NO_INPUT]: () => ({ title: 'No input', details: [] }),
}

function describeCancelledMove({ analysis }: InputQualityReport, { drill: { cancelledMoveName } }: FeedbackContext): string | undefined {
  const move = analysis.stageTimings.at(-1)?.cancelledMove
  if (!move || cancelledMoveName === undefined) return undefined
  const { frames, minFrames } = move
  return `${cancelledMoveName} lasted ${formatFrames(frames)}. ${frames === minFrames ? 'That is the shortest possible.' : `The shortest possible is ${minFrames}.`}`
}

export function getAttemptFeedback(result: DrillResult, context: FeedbackContext): DrillFeedback {
  if (result.reason !== ATTEMPT_END_REASON.SUCCESS) {
    const { title, details } = FAILURE_DESCRIPTIONS[result.reason](result, context)
    const early = result.beganBeforeGo ? [`You started before “${DRILL_GO_LABEL}”, and only what comes after it counts.`] : []
    const fallback = result.reason === ATTEMPT_END_REASON.NO_INPUT ? [] : [`The drill needed ${context.notation.formatCommand(context.drill.goal)}.`]
    return { tone: FEEDBACK_TONE.FAILURE, title, details: [...early, ...(details.length > 0 ? details : fallback)] }
  }
  const { report } = result
  const warning = report && describeWorkedPress(report, context.notation)
  const cancelledMove = report && describeCancelledMove(report, context)
  const duration = describeDuration(result)
  return {
    tone: warning === undefined ? FEEDBACK_TONE.SUCCESS : FEEDBACK_TONE.WARNING,
    title: report?.grade ? GRADE_LABELS[report.grade] : 'Success',
    details: [
      ...(warning === undefined ? [] : [warning]),
      ...(cancelledMove === undefined ? [] : [cancelledMove]),
      ...(report ? describeTries(report.analysis, duration, context, true) : [duration]),
    ],
  }
}

export function getLiveFeedback(report: InputQualityReport | undefined, context: FeedbackContext): DrillFeedback | undefined {
  if (!report || report.completed) return undefined
  const early = getEarlyPresses(report).at(-1)
  if (early) {
    const text = `${context.notation.formatPart(...early.inputs)} came ${formatFrames(early.framesEarly)} too early. Press it again.`
    return { tone: FEEDBACK_TONE.WARNING, title: 'Too early', details: [text] }
  }
  const missedTap = getMissedTap(report)
  if (missedTap) return { tone: FEEDBACK_TONE.WARNING, title: 'Too short', details: [`${describeUnseenInput(missedTap, context.notation)} Press it again.`] }
  const miss = hasOnlyDirections(context.drill.goal) ? report.analysis.missed?.at(-1) : undefined
  const missText = miss && describeMiss(miss, 'It', context)
  return missText === undefined ? undefined : { tone: FEEDBACK_TONE.WARNING, title: 'Try again', details: [missText] }
}
