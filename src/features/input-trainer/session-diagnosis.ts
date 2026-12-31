import { MATCHED_INPUT_KIND, type CommandDescription, type DirectionDescription } from '@/engine'
import { SEQUENCE_CHECK } from '@/engine/implementations/2d/sequence/checks'
import { DIRECTION_PATTERN_KIND, INPUT_EDGE_FRAMES } from '@/engine/implementations/2d/sequence/command'
import { toTickSpan, type TickSpan } from '@/engine/observers/input-analysis'
import { getRequiredDirections, getStageInputs, MIN_CHORD_BUTTONS } from '@/engine/observers/input-quality-parts'
import {
  ATTEMPT_CAUSE_KIND,
  DIRECTION_PROGRESS,
  getAttemptCause,
  isTapStage,
  type AttemptCause,
  type CauseDrillContext,
} from './attempt-cause'
import { getCloseCalls, isCloseCallWarning } from './close-calls'
import { FEEDBACK_TONE } from './drill-feedback'
import { getLastTick, type DrillAttempt } from './drill-session'
import { countEventButtons, getButtonStageIndex, getMotionOptions, type ButtonEvents } from './input-timing'
import { measureValues, type ValueStats } from './value-stats'

const MIN_RECURRING_COUNT = 2
const MIN_CONSISTENCY_SAMPLES = 2

export const DIAGNOSIS_CAUSE_GROUP = {
  LATE_BUTTON: 'late-button',
  EARLY_BUTTON: 'early-button',
  CHORD_SPREAD: 'chord-spread',
  SLOW_MOTION: 'slow-motion',
  EARLY_TRANSITION: 'early-transition',
  SKIPPED_DIRECTION: 'skipped-direction',
  INCOMPLETE_MOTION: 'incomplete-motion',
  MISSING_BUTTON: 'missing-button',
  HOLD_TOO_SHORT: 'hold-too-short',
  HOLD_TOO_LONG: 'hold-too-long',
  BUTTON_RELEASED_TOO_EARLY: 'button-released-too-early',
  LATE_CANCEL: 'late-cancel',
  DOUBLE_TAP_HOLD_TOO_LONG: 'double-tap-hold-too-long',
  LATE_SECOND_TAP: 'late-second-tap',
  EARLY_SECOND_TAP: 'early-second-tap',
  DOUBLE_TAP_STRAY_DIRECTION: 'double-tap-stray-direction',
  FOLLOW_UP_TOO_LATE: 'follow-up-too-late',
  EARLY_PRESS: 'early-press',
  INPUT_TOO_SHORT: 'input-too-short',
  MOVE_PRIORITY_CLASH: 'move-priority-clash',
  WRONG_CHOSEN_INPUT: 'wrong-chosen-input',
  NEEDED_RETRY: 'needed-retry',
  EXTRA_BUTTONS: 'extra-buttons',
  CLOSE_CALL: 'close-call',
  STARTED_BEFORE_GO: 'started-before-go',
  NO_INPUT: 'no-input',
  INPUT_NOT_COMPLETED: 'input-not-completed',
} as const

export type DiagnosisCauseGroup = typeof DIAGNOSIS_CAUSE_GROUP[keyof typeof DIAGNOSIS_CAUSE_GROUP]

export const DIAGNOSIS_SCOPE = {
  MISSES: 'misses',
  SUCCESSES: 'successes',
} as const

export type AttemptEvidence = TickSpan & { tone: typeof FEEDBACK_TONE.FAILURE | typeof FEEDBACK_TONE.WARNING }

type CauseGroupSummary = {
  group: DiagnosisCauseGroup
  count: number
  representativeIndex: number
  representativeCause: AttemptCause
}

export const CONSISTENCY_METRIC_KIND = {
  CANCEL_LENGTH: 'cancel-length',
  CHARGE_HOLD: 'charge-hold',
  BUTTON_GAP: 'button-gap',
  BUTTON_AFTER_DIRECTION: 'button-after-direction',
  FOLLOW_UP_GAP: 'follow-up-gap',
  MOTION_LENGTH: 'motion-length',
} as const

export type ConsistencyMetric =
  | ValueStats & { kind: typeof CONSISTENCY_METRIC_KIND.CANCEL_LENGTH }
  | ValueStats & { kind: typeof CONSISTENCY_METRIC_KIND.CHARGE_HOLD; input: string }
  | ValueStats & { kind: typeof CONSISTENCY_METRIC_KIND.BUTTON_GAP }
  | ValueStats & { kind: typeof CONSISTENCY_METRIC_KIND.BUTTON_AFTER_DIRECTION; direction?: string; buttonEvents: ButtonEvents }
  | ValueStats & { kind: typeof CONSISTENCY_METRIC_KIND.FOLLOW_UP_GAP }
  | ValueStats & { kind: typeof CONSISTENCY_METRIC_KIND.MOTION_LENGTH }

export type SessionDiagnosis = {
  scope: typeof DIAGNOSIS_SCOPE[keyof typeof DIAGNOSIS_SCOPE]
  scopedAttempts: number
  primaryCause?: CauseGroupSummary
  otherCauses: readonly CauseGroupSummary[]
  consistency?: ConsistencyMetric
}

export function getAttemptCauseGroup(cause: AttemptCause): DiagnosisCauseGroup | undefined {
  switch (cause.kind) {
    case ATTEMPT_CAUSE_KIND.PERFECT:
      return undefined
    case ATTEMPT_CAUSE_KIND.RULE_REQUIRED_INPUT:
      return cause.underlyingCause ? getAttemptCauseGroup(cause.underlyingCause) : DIAGNOSIS_CAUSE_GROUP.INPUT_NOT_COMPLETED
    case ATTEMPT_CAUSE_KIND.RULE_SCORE_TOO_LOW:
      return cause.scoreCause ? getAttemptCauseGroup(cause.scoreCause) : DIAGNOSIS_CAUSE_GROUP.INPUT_NOT_COMPLETED
    case ATTEMPT_CAUSE_KIND.BUTTON_TOO_LATE:
    case ATTEMPT_CAUSE_KIND.CHARGE_TO_BUTTON_LATE:
      return DIAGNOSIS_CAUSE_GROUP.LATE_BUTTON
    case ATTEMPT_CAUSE_KIND.BUTTON_TOO_EARLY:
    case ATTEMPT_CAUSE_KIND.BUTTON_BEFORE_DIRECTION:
      return DIAGNOSIS_CAUSE_GROUP.EARLY_BUTTON
    case ATTEMPT_CAUSE_KIND.BUTTON_TIMING:
      return cause.offsetFrames < 0 ? DIAGNOSIS_CAUSE_GROUP.EARLY_BUTTON : DIAGNOSIS_CAUSE_GROUP.LATE_BUTTON
    case ATTEMPT_CAUSE_KIND.CHORD_TOO_WIDE:
    case ATTEMPT_CAUSE_KIND.CHORD_SPREAD:
      return DIAGNOSIS_CAUSE_GROUP.CHORD_SPREAD
    case ATTEMPT_CAUSE_KIND.MOTION_STEP_TOO_SLOW:
    case ATTEMPT_CAUSE_KIND.TURN_TOO_SLOW:
      return DIAGNOSIS_CAUSE_GROUP.SLOW_MOTION
    case ATTEMPT_CAUSE_KIND.SLOW_TRANSITION:
      return cause.offsetFrames < 0 ? DIAGNOSIS_CAUSE_GROUP.EARLY_TRANSITION : DIAGNOSIS_CAUSE_GROUP.SLOW_MOTION
    case ATTEMPT_CAUSE_KIND.MISSING_DIRECTION:
      return cause.progress === DIRECTION_PROGRESS.SKIPPED ? DIAGNOSIS_CAUSE_GROUP.SKIPPED_DIRECTION : DIAGNOSIS_CAUSE_GROUP.INCOMPLETE_MOTION
    case ATTEMPT_CAUSE_KIND.INCOMPLETE_MOTION:
      return DIAGNOSIS_CAUSE_GROUP.INCOMPLETE_MOTION
    case ATTEMPT_CAUSE_KIND.MISSING_BUTTON:
      return DIAGNOSIS_CAUSE_GROUP.MISSING_BUTTON
    case ATTEMPT_CAUSE_KIND.CHARGE_TOO_SHORT:
      return DIAGNOSIS_CAUSE_GROUP.HOLD_TOO_SHORT
    case ATTEMPT_CAUSE_KIND.HOLD_DURATION_MISSED:
      return cause.actual >= cause.allowed ? DIAGNOSIS_CAUSE_GROUP.HOLD_TOO_LONG : DIAGNOSIS_CAUSE_GROUP.HOLD_TOO_SHORT
    case ATTEMPT_CAUSE_KIND.HOLD_LENGTH:
      return cause.offsetFrames < 0 ? DIAGNOSIS_CAUSE_GROUP.HOLD_TOO_SHORT : DIAGNOSIS_CAUSE_GROUP.HOLD_TOO_LONG
    case ATTEMPT_CAUSE_KIND.BUTTON_RELEASED_TOO_EARLY:
      return DIAGNOSIS_CAUSE_GROUP.BUTTON_RELEASED_TOO_EARLY
    case ATTEMPT_CAUSE_KIND.CANCEL_TOO_LATE:
    case ATTEMPT_CAUSE_KIND.LATE_CANCEL:
      return DIAGNOSIS_CAUSE_GROUP.LATE_CANCEL
    case ATTEMPT_CAUSE_KIND.DOUBLE_TAP_HOLD_TOO_LONG:
      return DIAGNOSIS_CAUSE_GROUP.DOUBLE_TAP_HOLD_TOO_LONG
    case ATTEMPT_CAUSE_KIND.DOUBLE_TAP_NEUTRAL_TOO_LONG:
      return DIAGNOSIS_CAUSE_GROUP.LATE_SECOND_TAP
    case ATTEMPT_CAUSE_KIND.LATE_REPEATED_TAP:
      return cause.offsetFrames < 0 ? DIAGNOSIS_CAUSE_GROUP.EARLY_SECOND_TAP : DIAGNOSIS_CAUSE_GROUP.LATE_SECOND_TAP
    case ATTEMPT_CAUSE_KIND.DOUBLE_TAP_STRAY_DIRECTION:
      return DIAGNOSIS_CAUSE_GROUP.DOUBLE_TAP_STRAY_DIRECTION
    case ATTEMPT_CAUSE_KIND.FOLLOW_UP_MISSED:
      if (cause.isDash) return DIAGNOSIS_CAUSE_GROUP.LATE_SECOND_TAP
      return cause.actual >= cause.allowed ? DIAGNOSIS_CAUSE_GROUP.FOLLOW_UP_TOO_LATE : DIAGNOSIS_CAUSE_GROUP.EARLY_PRESS
    case ATTEMPT_CAUSE_KIND.FOLLOW_UP_TIMING:
      return cause.offsetFrames < 0 ? DIAGNOSIS_CAUSE_GROUP.EARLY_PRESS : DIAGNOSIS_CAUSE_GROUP.FOLLOW_UP_TOO_LATE
    case ATTEMPT_CAUSE_KIND.EARLY_PRESS_FAILED:
    case ATTEMPT_CAUSE_KIND.IGNORED_EARLY_PRESS:
      return DIAGNOSIS_CAUSE_GROUP.EARLY_PRESS
    case ATTEMPT_CAUSE_KIND.INPUT_TOO_SHORT:
      return DIAGNOSIS_CAUSE_GROUP.INPUT_TOO_SHORT
    case ATTEMPT_CAUSE_KIND.MOVE_PRIORITY_CLASH:
      return DIAGNOSIS_CAUSE_GROUP.MOVE_PRIORITY_CLASH
    case ATTEMPT_CAUSE_KIND.WRONG_CHOSEN_INPUT:
      return DIAGNOSIS_CAUSE_GROUP.WRONG_CHOSEN_INPUT
    case ATTEMPT_CAUSE_KIND.SUCCEEDED_AFTER_RETRY:
      return DIAGNOSIS_CAUSE_GROUP.NEEDED_RETRY
    case ATTEMPT_CAUSE_KIND.EXTRA_BUTTONS:
      return DIAGNOSIS_CAUSE_GROUP.EXTRA_BUTTONS
    case ATTEMPT_CAUSE_KIND.STARTED_BEFORE_GO:
      return DIAGNOSIS_CAUSE_GROUP.STARTED_BEFORE_GO
    case ATTEMPT_CAUSE_KIND.NO_INPUT:
      return DIAGNOSIS_CAUSE_GROUP.NO_INPUT
    case ATTEMPT_CAUSE_KIND.INPUT_NOT_COMPLETED:
      return DIAGNOSIS_CAUSE_GROUP.INPUT_NOT_COMPLETED
  }
}

export function getAttemptEvidence(attempt: DrillAttempt, cause: AttemptCause): AttemptEvidence | undefined {
  const { goTick, endTick, inputDelayFrames } = attempt.times
  const span = cause.kind === ATTEMPT_CAUSE_KIND.STARTED_BEFORE_GO ? toTickSpan(goTick + inputDelayFrames) : cause.evidence
  if (!span) return undefined
  const maxTick = Math.max(endTick, getLastTick(attempt.runs))
  if (span.endTick < goTick || span.startTick > maxTick) return undefined
  return {
    startTick: Math.max(goTick, span.startTick),
    endTick: Math.min(maxTick, span.endTick),
    tone: attempt.result.success ? FEEDBACK_TONE.WARNING : FEEDBACK_TONE.FAILURE,
  }
}

function summarizeValues(values: readonly number[]): ValueStats | undefined {
  return values.length < MIN_CONSISTENCY_SAMPLES ? undefined : measureValues(values)
}

function getSharedDirection(directions: readonly (string | undefined)[], pattern: DirectionDescription['pattern']): string | undefined {
  if (pattern === DIRECTION_PATTERN_KIND.ROTATION) return undefined
  const [first] = directions
  return first !== undefined && directions.every((step) => step === first) ? first : undefined
}

function findChargeStage({ stages }: CommandDescription): { stageIndex: number; input: string } | undefined {
  for (const [stageIndex, stage] of stages.entries()) {
    if (!stage.directions) continue
    for (const steps of getMotionOptions(stage.directions)) {
      const step = steps.find(({ minHoldFrames }) => minHoldFrames !== undefined)
      const input = step?.region ?? step?.accepts?.[0]
      if (input !== undefined) return { stageIndex, input }
    }
  }
  return undefined
}

function findTimedFollowUpStage(goal: CommandDescription): number | undefined {
  const stageIndex = goal.stages.findIndex(({ minGapFromPrevious, maxGapFromPrevious }, index) => (
    index > 0 && !isTapStage(goal, index) && (minGapFromPrevious !== undefined || maxGapFromPrevious !== undefined)
  ))
  return stageIndex < 0 ? undefined : stageIndex
}

function getLastMiss({ result: { report } }: DrillAttempt) {
  return report?.analysis.missed?.at(-1)
}

function getCancelLength(attempts: readonly DrillAttempt[], { cancelledMoveName }: CauseDrillContext): ConsistencyMetric | undefined {
  if (cancelledMoveName === undefined) return undefined
  const range = summarizeValues(attempts.flatMap((attempt) => {
    const cancelled = attempt.result.report?.analysis.stageTimings.find(({ cancelledMove }) => cancelledMove !== undefined)?.cancelledMove
    if (cancelled) return [cancelled.frames]
    const miss = getLastMiss(attempt)
    return miss?.check === SEQUENCE_CHECK.CANCEL_WINDOW ? [miss.actual + INPUT_EDGE_FRAMES] : []
  }))
  return range && { kind: CONSISTENCY_METRIC_KIND.CANCEL_LENGTH, ...range }
}

function getChargeHold(attempts: readonly DrillAttempt[], { goal }: CauseDrillContext): ConsistencyMetric | undefined {
  const chargeStage = findChargeStage(goal)
  if (!chargeStage) return undefined
  const range = summarizeValues(attempts.flatMap(({ result: { report } }) => {
    const hold = report?.analysis.matched.find((entry) => (
      entry.kind === MATCHED_INPUT_KIND.HOLD
      && entry.inputKind === MATCHED_INPUT_KIND.DIRECTION
      && entry.stage === chargeStage.stageIndex
    ))
    return hold?.kind === MATCHED_INPUT_KIND.HOLD ? [hold.heldFrames] : []
  }))
  return range && { kind: CONSISTENCY_METRIC_KIND.CHARGE_HOLD, input: chargeStage.input, ...range }
}

function getButtonGap(attempts: readonly DrillAttempt[], { goal }: CauseDrillContext): ConsistencyMetric | undefined {
  const buttons = goal.stages[getButtonStageIndex(goal)]?.buttons ?? []
  if (countEventButtons(buttons) < MIN_CHORD_BUTTONS) return undefined
  const range = summarizeValues(attempts.flatMap(({ timing }) => timing.buttonGap ? [timing.buttonGap.gapMs] : []))
  return range && { kind: CONSISTENCY_METRIC_KIND.BUTTON_GAP, ...range }
}

type ButtonOffset = { offset: number; direction?: string }

function getButtonOffset(attempt: DrillAttempt, stageIndex: number): ButtonOffset | undefined {
  const { report } = attempt.result
  if (report?.stages[stageIndex]?.completed) {
    const inputs = getStageInputs(report.analysis.matched, stageIndex)
    const { buttons } = inputs
    const last = getRequiredDirections(inputs).at(-1)
    if (!last || buttons.length === 0) return undefined
    const directionTick = last.isHold ? last.endTick : last.startTick
    return { offset: Math.min(...buttons.map(({ tick }) => tick)) - directionTick, direction: last.step }
  }
  const miss = getLastMiss(attempt)
  const { direction, directionTick } = miss?.inputs ?? {}
  if (miss?.stage !== stageIndex || miss.check !== SEQUENCE_CHECK.BUTTON_WINDOW || !miss.span || directionTick === undefined) return undefined
  return { offset: miss.span.startTick - directionTick, direction }
}

function getButtonAfterDirection(attempts: readonly DrillAttempt[], { goal, cancelledMoveName }: CauseDrillContext): ConsistencyMetric | undefined {
  if (cancelledMoveName !== undefined) return undefined
  const stageIndex = getButtonStageIndex(goal)
  const { directions, buttons } = goal.stages[stageIndex] ?? {}
  if (!directions || !buttons) return undefined
  const observations = attempts.flatMap((attempt) => getButtonOffset(attempt, stageIndex) ?? [])
  const range = summarizeValues(observations.map(({ offset }) => offset))
  return range && {
    kind: CONSISTENCY_METRIC_KIND.BUTTON_AFTER_DIRECTION,
    direction: getSharedDirection(observations.map(({ direction }) => direction), directions.pattern),
    buttonEvents: buttons,
    ...range,
  }
}

function getFollowUpGap(attempts: readonly DrillAttempt[], { goal }: CauseDrillContext): ConsistencyMetric | undefined {
  const stageIndex = findTimedFollowUpStage(goal)
  if (stageIndex === undefined) return undefined
  const range = summarizeValues(attempts.flatMap((attempt) => {
    const gap = attempt.result.report?.analysis.stageTimings[stageIndex]?.gapFromPrevious
    if (gap !== undefined) return [gap]
    const miss = getLastMiss(attempt)
    return miss?.stage === stageIndex && miss.check === SEQUENCE_CHECK.STAGE_GAPS ? [miss.actual] : []
  }))
  return range && { kind: CONSISTENCY_METRIC_KIND.FOLLOW_UP_GAP, ...range }
}

function getMotionLength(attempts: readonly DrillAttempt[]): ConsistencyMetric | undefined {
  const range = summarizeValues(attempts.flatMap(({ result: { success, report } }) => (
    success && report?.durationFrames !== undefined ? [report.durationFrames] : []
  )))
  return range && { kind: CONSISTENCY_METRIC_KIND.MOTION_LENGTH, ...range }
}

function getConsistencyMetric(attempts: readonly DrillAttempt[], drill: CauseDrillContext): ConsistencyMetric | undefined {
  return getCancelLength(attempts, drill)
    ?? getChargeHold(attempts, drill)
    ?? getButtonGap(attempts, drill)
    ?? getButtonAfterDirection(attempts, drill)
    ?? getFollowUpGap(attempts, drill)
    ?? getMotionLength(attempts)
}

type GroupedAttempt = { index: number; cause: AttemptCause; hasEvidence: boolean }

function summarizeCauseGroup(group: DiagnosisCauseGroup, grouped: readonly GroupedAttempt[]): CauseGroupSummary {
  const { index, cause } = grouped.filter(({ hasEvidence }) => hasEvidence).at(-1) ?? grouped.at(-1)!
  return { group, count: grouped.length, representativeIndex: index, representativeCause: cause }
}

export function getSessionDiagnosis(attempts: readonly DrillAttempt[], drill: CauseDrillContext): SessionDiagnosis | undefined {
  if (attempts.length === 0) return undefined
  const indexed = attempts.map((attempt, index) => ({ attempt, index }))
  const failed = indexed.filter(({ attempt }) => !attempt.result.success)
  const scope = failed.length > 0 ? DIAGNOSIS_SCOPE.MISSES : DIAGNOSIS_SCOPE.SUCCESSES
  const scoped = failed.length > 0 ? failed : indexed

  const groups = new Map<DiagnosisCauseGroup, GroupedAttempt[]>()
  for (const { attempt, index } of scoped) {
    const attemptCause = getAttemptCause(attempt.result, drill)
    const closeCall = attemptCause.kind === ATTEMPT_CAUSE_KIND.PERFECT
      ? getCloseCalls(attempt.result, drill).find((candidate) => isCloseCallWarning(candidate))
      : undefined
    const cause = closeCall?.cause ?? attemptCause
    const group = closeCall ? DIAGNOSIS_CAUSE_GROUP.CLOSE_CALL : getAttemptCauseGroup(cause)
    if (!group) continue
    const grouped = groups.get(group) ?? []
    grouped.push({ index, cause, hasEvidence: getAttemptEvidence(attempt, cause) !== undefined })
    groups.set(group, grouped)
  }

  const causes = [...groups]
    .map(([group, grouped]) => summarizeCauseGroup(group, grouped))
    .sort((first, second) => second.count - first.count || second.representativeIndex - first.representativeIndex)

  const [top] = causes
  const isRecurring = (top?.count ?? 0) >= MIN_RECURRING_COUNT
  const isOnlyMiss = scope === DIAGNOSIS_SCOPE.MISSES && scoped.length === 1
  const primaryCause = isRecurring || isOnlyMiss ? top : undefined
  let otherCauses: readonly CauseGroupSummary[] = []
  if (primaryCause) otherCauses = causes.slice(1)
  else if (scope === DIAGNOSIS_SCOPE.MISSES) otherCauses = causes

  return { scope, scopedAttempts: scoped.length, primaryCause, otherCauses, consistency: getConsistencyMetric(attempts, drill) }
}
