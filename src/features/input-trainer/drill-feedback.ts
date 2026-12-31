import type { I18n } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import { BUTTON_EDGE, INPUT_EDGE_KIND, MATCHED_INPUT_KIND } from '@/engine'
import { NUMPAD_DIRECTION_BY_STEP } from '@/engine/implementations/2d/directions'
import { BUTTON_TRIGGER_KIND } from '@/engine/implementations/2d/sequence/command'
import { ATTEMPT_END_REASON } from '@/engine/implementations/game-modes/input-exercise'
import { INPUT_GRADE } from '@/engine/observers/graders'
import type { InputQualityReport } from '@/engine/observers/input-quality'
import { MIN_CHORD_BUTTONS } from '@/engine/observers/input-quality-parts'
import type { UnseenInput } from '@/engine/observers/input-real-time'
import { DETAIL_SEPARATOR, formatDuration, formatFrames, formatList, formatMilliseconds } from '@/i18n/format'
import type { DirectionNotation } from '@/lib/eddieinput'
import type { CommandNotation } from '@/lib/notation-format'
import {
  ATTEMPT_CAUSE_KIND,
  DIRECTION_PROGRESS,
  getAttemptCause,
  getEarlierTryCauses,
  getEarlyPresses,
  getExtraButtonsCause,
  getMissCause,
  hasOnlyDirections,
  MISS_SUBJECT,
  reachesLimit,
  toEarlyPressCause,
  type AttemptCause,
  type NeededButtons,
} from './attempt-cause'
import { findBadgeCloseCall, getCloseCalls, isCloseCallWarning, type CloseCall } from './close-calls'
import type { Drill, DrillResult } from './drill-session'
import { formatChosenButtons, formatChosenInputs } from './exercises'
import type { ButtonEvents } from './input-timing'

export const FEEDBACK_TONE = {
  SUCCESS: 'success',
  WARNING: 'warning',
  FAILURE: 'failure',
} as const

const EARLY_INPUT_TITLE = msg({ id: 'inputTrainer.feedback.tooEarly' })
const PRESS_AGAIN_HINT = msg({ id: 'inputTrainer.feedback.pressAgain' })
const FIRST_TRY_CUE = msg({ id: 'inputTrainer.feedback.cueFirstTry' })
const COMPLETE_MOTION_FASTER_CUE = msg({ id: 'inputTrainer.feedback.cueCompleteMotionFaster' })
const CANCEL_SOONER_CUE = msg({ id: 'inputTrainer.feedback.cueCancelSooner' })
const pressWithDirectionCue = (i18n: I18n, button: string, direction: string) => i18n.t('inputTrainer.feedback.cuePressWithDirection', { button, direction })
const pressTogetherCue = (i18n: I18n, buttons: string) => i18n.t('inputTrainer.feedback.cuePressTogether', { buttons })
const moveSoonerCue = (i18n: I18n, from: string, to: string) => i18n.t('inputTrainer.feedback.cueMoveSooner', { from, to })
const releaseSoonerCue = (i18n: I18n, input: string) => i18n.t('inputTrainer.feedback.cueReleaseSooner', { input })
const holdLongerCue = (i18n: I18n, input: string) => i18n.t('inputTrainer.feedback.cueHoldLonger', { input })
const tapAgainSoonerCue = (i18n: I18n, direction: string) => i18n.t('inputTrainer.feedback.cueTapAgainSooner', { direction })
export const SCORE_DECIMAL_PLACES = 0
const FIRST_TRY_NUMBER = 1
const EARLY_PRESS_OFFSET_SEPARATOR = ', '
const TRY_SUMMARY_SEPARATOR = ' '

export type DrillFeedback = {
  tone: typeof FEEDBACK_TONE[keyof typeof FEEDBACK_TONE]
  title: string
  meta?: string
  reason?: string
  cue?: string
}

type AttemptReview = {
  cause: AttemptCause
  evidenceCause: AttemptCause
  badge: DrillFeedback
  details: string[]
}

export type FeedbackContext = {
  i18n: I18n
  notation: CommandNotation
  directionNotation?: DirectionNotation
  drill: Pick<Drill, 'goal' | 'moves' | 'chosenInputs' | 'chosenButtons' | 'cancelledMoveName' | 'buttons' | 'buttonWindowFrames'>
}

export const GRADE_LABELS = {
  [INPUT_GRADE.PERFECT]: msg({ id: 'inputTrainer.feedback.grade.perfect' }),
  [INPUT_GRADE.NEAR_PERFECT]: msg({ id: 'inputTrainer.feedback.grade.nearPerfect' }),
  [INPUT_GRADE.GOOD]: msg({ id: 'inputTrainer.feedback.grade.good' }),
  [INPUT_GRADE.FAIR]: msg({ id: 'inputTrainer.feedback.grade.fair' }),
  [INPUT_GRADE.SLOPPY]: msg({ id: 'inputTrainer.feedback.grade.sloppy' }),
}

const WARNING_GRADES: ReadonlySet<string> = new Set([INPUT_GRADE.FAIR, INPUT_GRADE.SLOPPY])

type CauseMessage = { reason?: string; cue?: string }

function directionName(step: string, { notation, directionNotation, i18n }: FeedbackContext): string | undefined {
  const digit = NUMPAD_DIRECTION_BY_STEP.get(step)
  const label = directionNotation?.directions.find(({ id }) => id === digit)?.label
  return label === undefined ? undefined : i18n.t('inputTrainer.feedback.directionWithNotation', { label: label.toLowerCase(), notation: notation.formatPart(step) })
}

function formatGoal({ notation, drill }: FeedbackContext): string {
  return notation.formatCommand(drill.goal)
}

function formatOffset(actual: number, allowed: number, i18n: I18n): string {
  return formatFrames(i18n, Math.abs(actual - allowed))
}

export function formatDirectionRef(step: string, context: FeedbackContext): string {
  return directionName(step, context) ?? context.notation.formatPart(step)
}

function describeDuration({ frames, report }: DrillResult, { i18n }: FeedbackContext): string {
  return formatDuration(i18n, report?.durationFrames ?? frames, report?.durationMs)
}

function getFollowGoalCue(context: FeedbackContext): string {
  return context.i18n.t('inputTrainer.feedback.cueFollowGoal', { goal: formatGoal(context) })
}

type ButtonMissCause = Extract<AttemptCause, { kind: typeof ATTEMPT_CAUSE_KIND.BUTTON_TOO_LATE | typeof ATTEMPT_CAUSE_KIND.BUTTON_TOO_EARLY }>

// The cue supplies the press or release verb.
export function formatButtonNames(events: ButtonEvents, { notation }: FeedbackContext): string {
  return notation.formatCommand({ stages: [{ buttons: events.map(({ groups }) => ({ groups, trigger: BUTTON_TRIGGER_KIND.PRESS })) }] })
}

function listButtons(buttons: readonly string[], { i18n, notation }: FeedbackContext): string {
  return formatList(i18n, buttons.map((button) => notation.formatPart(button)))
}

function describeButtonMiss(cause: ButtonMissCause, context: FeedbackContext): string {
  const { i18n } = context
  const isLate = cause.kind === ATTEMPT_CAUSE_KIND.BUTTON_TOO_LATE
  const goal = formatGoal(context)
  const duration = formatOffset(cause.actual, cause.allowed, i18n)
  const mixesPressAndRelease = cause.needed.pressed !== undefined && cause.needed.released !== undefined
  if (cause.buttons.length > 0 && (cause.isPartOfStage || mixesPressAndRelease)) {
    const buttons = listButtons(cause.buttons, context)
    return isLate
      ? i18n.t('inputTrainer.feedback.namedButtonsTooLateForGoal', { buttons, duration, goal })
      : i18n.t('inputTrainer.feedback.namedButtonsTooEarlyForGoal', { buttons, duration, goal })
  }
  if (cause.subject === MISS_SUBJECT.MOVE) {
    return isLate
      ? i18n.t('inputTrainer.feedback.inputTooLateForGoal', { duration, goal })
      : i18n.t('inputTrainer.feedback.inputTooEarlyForGoal', { duration, goal })
  }
  return isLate
    ? i18n.t('inputTrainer.feedback.buttonTooLateForGoal', { duration, goal })
    : i18n.t('inputTrainer.feedback.buttonTooEarlyForGoal', { duration, goal })
}

function getButtonCue({ pressed, released }: NeededButtons, step: string, context: FeedbackContext): string | undefined {
  const { i18n, notation } = context
  const direction = notation.formatPart(step)
  const pressedNames = pressed && formatButtonNames(pressed, context)
  const releasedNames = released && formatButtonNames(released, context)
  if (pressedNames !== undefined && releasedNames !== undefined) {
    return i18n.t('inputTrainer.feedback.cueReleaseAndPressWithDirection', { released: releasedNames, pressed: pressedNames, direction })
  }
  if (releasedNames !== undefined) return i18n.t('inputTrainer.feedback.cueReleaseWithDirection', { button: releasedNames, direction })
  return pressedNames === undefined ? undefined : pressWithDirectionCue(i18n, pressedNames, direction)
}

function getButtonMissCue(cause: ButtonMissCause, context: FeedbackContext): string {
  const cue = cause.direction === undefined ? undefined : getButtonCue(cause.needed, cause.direction, context)
  if (cue !== undefined) return cue
  return cause.kind === ATTEMPT_CAUSE_KIND.BUTTON_TOO_LATE
    ? context.i18n.t('inputTrainer.feedback.cuePressButtonSooner')
    : context.i18n.t('inputTrainer.feedback.cuePressButtonLater')
}

function getFirstTryCue(firstTryCause: AttemptCause | undefined, context: FeedbackContext): string {
  const cue = firstTryCause && formatCause(firstTryCause, context).cue
  return cue === undefined ? context.i18n.t(FIRST_TRY_CUE) : context.i18n.t('inputTrainer.feedback.cueForFirstTry', { cue })
}

function formatFollowUp(isLate: boolean, duration: string, i18n: I18n): CauseMessage {
  return isLate
    ? { reason: i18n.t('inputTrainer.feedback.followUpTooLate', { duration }), cue: i18n.t('inputTrainer.feedback.cueFollowUpSooner') }
    : { reason: i18n.t('inputTrainer.feedback.followUpTooEarly', { duration }), cue: i18n.t('inputTrainer.feedback.cueFollowUpLater') }
}

function formatTrySummary(cause: AttemptCause, context: FeedbackContext): string {
  const { reason, cue } = formatCause(cause, context)
  return [reason, cue].filter((part): part is string => part !== undefined && part.length > 0).join(TRY_SUMMARY_SEPARATOR)
}

function describeMoveName(commandId: string | undefined, { notation, drill }: FeedbackContext): string | undefined {
  const move = commandId === undefined ? undefined : drill.moves.get(commandId)
  return move && notation.formatCommand(move)
}

export function formatCause(cause: AttemptCause, context: FeedbackContext): CauseMessage {
  const { i18n, notation, drill } = context
  switch (cause.kind) {
    case ATTEMPT_CAUSE_KIND.PERFECT: {
      if (cause.openHold) return { reason: i18n.t('inputTrainer.feedback.openHold', { input: notation.formatPart(cause.openHold.step), duration: formatFrames(i18n, cause.openHold.frames) }) }
      if (cause.isInhuman) return { reason: i18n.t('inputTrainer.feedback.framePerfect') }
      if (cause.cancelledMoveFrames === undefined || drill.cancelledMoveName === undefined) return {}
      return { reason: i18n.t('inputTrainer.feedback.shortestLength', { move: drill.cancelledMoveName, duration: formatFrames(i18n, cause.cancelledMoveFrames) }) }
    }
    case ATTEMPT_CAUSE_KIND.SLOW_TRANSITION: {
      const duration = formatFrames(i18n, Math.abs(cause.offsetFrames))
      const from = notation.formatPart(cause.from)
      if (cause.from && cause.from === cause.to) {
        return {
          reason: i18n.t('inputTrainer.feedback.motionSlowAfterDirection', { direction: from, duration }),
          cue: i18n.t(COMPLETE_MOTION_FASTER_CUE),
        }
      }
      const to = notation.formatPart(cause.to)
      const isSlow = cause.offsetFrames > 0
      return {
        reason: isSlow
          ? i18n.t('inputTrainer.feedback.transitionSlow', { from, to, duration })
          : i18n.t('inputTrainer.feedback.transitionEarly', { from, to, duration }),
        cue: isSlow
          ? moveSoonerCue(i18n, from, to)
          : i18n.t('inputTrainer.feedback.cueMoveLater', { from, to }),
      }
    }
    case ATTEMPT_CAUSE_KIND.LATE_REPEATED_TAP: {
      const direction = notation.formatPart(cause.step)
      const duration = formatFrames(i18n, Math.abs(cause.offsetFrames))
      const isLate = cause.offsetFrames > 0
      return {
        reason: isLate
          ? i18n.t('inputTrainer.feedback.secondTapLate', { direction, duration })
          : i18n.t('inputTrainer.feedback.secondTapEarly', { direction, duration }),
        cue: isLate
          ? tapAgainSoonerCue(i18n, direction)
          : i18n.t('inputTrainer.feedback.cueTapAgainLater', { direction }),
      }
    }
    case ATTEMPT_CAUSE_KIND.BUTTON_TIMING: {
      const button = notation.formatPart(cause.button)
      const cueButton = notation.formatPart(...cause.cueButtons)
      const direction = notation.formatPart(cause.direction)
      const duration = formatFrames(i18n, Math.abs(cause.offsetFrames))
      const isLate = cause.offsetFrames > 0
      if (cause.isRelease) {
        return {
          reason: isLate
            ? i18n.t('inputTrainer.feedback.partReleaseLate', { button, duration })
            : i18n.t('inputTrainer.feedback.partReleaseEarly', { button, duration }),
          cue: i18n.t('inputTrainer.feedback.cueReleaseWithDirection', { button: cueButton, direction }),
        }
      }
      return {
        reason: isLate
          ? i18n.t('inputTrainer.feedback.partButtonLate', { button, duration })
          : i18n.t('inputTrainer.feedback.partButtonEarly', { button, duration }),
        cue: pressWithDirectionCue(i18n, cueButton, direction),
      }
    }
    case ATTEMPT_CAUSE_KIND.CHORD_SPREAD: {
      const buttons = notation.formatPart(...cause.buttons)
      const duration = formatFrames(i18n, Math.abs(cause.offsetFrames))
      return {
        reason: i18n.t('inputTrainer.feedback.chordSpread', { buttons, duration }),
        cue: pressTogetherCue(i18n, buttons),
      }
    }
    case ATTEMPT_CAUSE_KIND.HOLD_LENGTH: {
      const input = notation.formatPart(cause.input)
      const duration = formatFrames(i18n, Math.abs(cause.offsetFrames))
      const isLong = cause.offsetFrames > 0
      return {
        reason: isLong
          ? i18n.t('inputTrainer.feedback.partHoldLong', { input, duration })
          : i18n.t('inputTrainer.feedback.partHoldShort', { input, duration }),
        cue: isLong ? releaseSoonerCue(i18n, input) : holdLongerCue(i18n, input),
      }
    }
    case ATTEMPT_CAUSE_KIND.FOLLOW_UP_TIMING:
      return formatFollowUp(cause.offsetFrames > 0, formatFrames(i18n, Math.abs(cause.offsetFrames)), i18n)
    case ATTEMPT_CAUSE_KIND.LATE_CANCEL: {
      const move = drill.cancelledMoveName ?? notation.formatPart(...cause.buttons)
      return {
        reason: i18n.t('inputTrainer.feedback.lengthAboveShortest', { move, duration: formatFrames(i18n, cause.frames), minFrames: cause.minFrames }),
        cue: i18n.t(CANCEL_SOONER_CUE),
      }
    }
    case ATTEMPT_CAUSE_KIND.IGNORED_EARLY_PRESS: {
      const button = notation.formatPart(...cause.inputs)
      const count = cause.framesEarly.length
      const duration = formatFrames(i18n, cause.framesEarly.at(-1) ?? 0)
      return {
        reason: count === 1
          ? i18n.t('inputTrainer.feedback.secondPressWorked', { button, duration })
          : i18n.t('inputTrainer.feedback.lastPressCountWorked', { button, count, duration }),
        cue: i18n.t('inputTrainer.feedback.cueWaitBeforeButton', { button }),
      }
    }
    case ATTEMPT_CAUSE_KIND.SUCCEEDED_AFTER_RETRY: {
      const number = cause.failedTries + FIRST_TRY_NUMBER
      return {
        reason: i18n.t('inputTrainer.feedback.neededTries', { number }),
        cue: getFirstTryCue(cause.firstTryCause, context),
      }
    }
    case ATTEMPT_CAUSE_KIND.EXTRA_BUTTONS: {
      const buttons = listButtons(cause.buttons, context)
      return {
        reason: cause.count === 1
          ? i18n.t('inputTrainer.feedback.extraButtonPressed', { button: buttons })
          : i18n.t('inputTrainer.feedback.extraButtonsPressed', { buttons, count: cause.count }),
        cue: hasOnlyDirections(drill.goal)
          ? i18n.t('inputTrainer.feedback.cuePressNoButtons', { goal: formatGoal(context) })
          : i18n.t('inputTrainer.feedback.cuePressOnlyGoal', { goal: formatGoal(context) }),
      }
    }
    case ATTEMPT_CAUSE_KIND.WRONG_CHOSEN_INPUT: {
      const used = cause.isButton ? notation.formatPart(cause.usedInputId) : notation.formatInput(cause.usedInputId)
      const counted = cause.isButton ? formatChosenButtons(drill.chosenButtons, notation, i18n) : formatChosenInputs(drill.chosenInputs, notation, i18n)
      return {
        reason: i18n.t('inputTrainer.feedback.wrongInput', { used, counted }),
        cue: i18n.t('inputTrainer.feedback.cueUseCounted', { counted }),
      }
    }
    case ATTEMPT_CAUSE_KIND.RULE_REQUIRED_INPUT: {
      const underlying = cause.underlyingCause && formatCause(cause.underlyingCause, context)
      return {
        reason: underlying?.reason ?? i18n.t('inputTrainer.feedback.inputNotCompleted'),
        cue: underlying?.cue ?? getFollowGoalCue(context),
      }
    }
    case ATTEMPT_CAUSE_KIND.RULE_SCORE_TOO_LOW: {
      const scored = i18n.t('inputTrainer.feedback.scored', { goal: formatGoal(context), score: cause.score })
      const underlying = cause.scoreCause && formatCause(cause.scoreCause, context)
      return {
        reason: underlying?.reason ? [scored, underlying.reason].join(TRY_SUMMARY_SEPARATOR) : scored,
        cue: underlying?.cue ?? getFollowGoalCue(context),
      }
    }
    case ATTEMPT_CAUSE_KIND.MOVE_PRIORITY_CLASH: {
      const goal = formatGoal(context)
      const move = describeMoveName(cause.moveCommandId, context)
      return {
        reason: move === undefined
          ? i18n.t('inputTrainer.feedback.otherMoveHasPriority', { goal })
          : i18n.t('inputTrainer.feedback.namedMoveHasPriority', { goal, move }),
        cue: cause.hasExtraButtons
          ? i18n.t('inputTrainer.feedback.cuePressOnlyGoal', { goal })
          : i18n.t('inputTrainer.feedback.cueEnterCleanly', { goal }),
      }
    }
    case ATTEMPT_CAUSE_KIND.BUTTON_TOO_LATE:
    case ATTEMPT_CAUSE_KIND.BUTTON_TOO_EARLY:
      return { reason: describeButtonMiss(cause, context), cue: getButtonMissCue(cause, context) }
    case ATTEMPT_CAUSE_KIND.CANCEL_TOO_LATE:
      return {
        reason: i18n.t('inputTrainer.feedback.directionAfterButton', { duration: formatFrames(i18n, cause.actual), allowed: cause.allowed }),
        cue: i18n.t(CANCEL_SOONER_CUE),
      }
    case ATTEMPT_CAUSE_KIND.CHARGE_TO_BUTTON_LATE:
      return {
        reason: i18n.t('inputTrainer.feedback.buttonAfterCharge', { duration: formatFrames(i18n, cause.actual), allowed: cause.allowed }),
        cue: i18n.t('inputTrainer.feedback.cuePressAfterChargeSooner'),
      }
    case ATTEMPT_CAUSE_KIND.CHORD_TOO_WIDE: {
      const duration = formatFrames(i18n, cause.actual)
      return {
        reason: i18n.t('inputTrainer.feedback.namedButtonsApart', { buttons: listButtons(cause.buttons, context), duration, allowed: cause.allowed }),
        cue: cause.hasRelease
          ? i18n.t('inputTrainer.feedback.cueEnterTogether', { buttons: notation.formatCommand({ stages: [{ buttons: cause.chord }] }) })
          : pressTogetherCue(i18n, formatButtonNames(cause.chord, context)),
      }
    }
    case ATTEMPT_CAUSE_KIND.MOTION_STEP_TOO_SLOW: {
      const from = notation.formatPart(cause.from)
      if (cause.from && cause.from === cause.to) {
        return {
          reason: i18n.t('inputTrainer.feedback.tapsApart', { duration: formatFrames(i18n, cause.actual), allowed: cause.allowed }),
          cue: tapAgainSoonerCue(i18n, from),
        }
      }
      const to = notation.formatPart(cause.to)
      return {
        reason: i18n.t('inputTrainer.feedback.motionTransitionTooSlow', { from, to, duration: formatFrames(i18n, cause.actual), allowed: cause.allowed }),
        cue: moveSoonerCue(i18n, from, to),
      }
    }
    case ATTEMPT_CAUSE_KIND.DOUBLE_TAP_HOLD_TOO_LONG:
      return {
        reason: i18n.t('inputTrainer.feedback.firstTapHeldTooLong', { duration: formatFrames(i18n, cause.actual), allowed: cause.allowed }),
        cue: releaseSoonerCue(i18n, formatDirectionRef(cause.step, context)),
      }
    case ATTEMPT_CAUSE_KIND.DOUBLE_TAP_NEUTRAL_TOO_LONG:
      return {
        reason: i18n.t('inputTrainer.feedback.neutralBetweenTapsTooLong', { duration: formatFrames(i18n, cause.actual), allowed: cause.allowed }),
        cue: tapAgainSoonerCue(i18n, notation.formatPart(cause.step)),
      }
    case ATTEMPT_CAUSE_KIND.DOUBLE_TAP_STRAY_DIRECTION:
      return {
        reason: i18n.t('inputTrainer.feedback.onlyNeutralBetweenTaps'),
        cue: i18n.t('inputTrainer.feedback.cueReturnToNeutral'),
      }
    case ATTEMPT_CAUSE_KIND.BUTTON_RELEASED_TOO_EARLY:
      return {
        reason: i18n.t('inputTrainer.feedback.buttonReleasedTooEarly'),
        cue: i18n.t('inputTrainer.feedback.cueKeepButtonHeld'),
      }
    case ATTEMPT_CAUSE_KIND.HOLD_DURATION_MISSED: {
      const duration = formatFrames(i18n, cause.actual)
      const difference = formatOffset(cause.actual, cause.allowed, i18n)
      const isLong = reachesLimit(cause)
      const input = notation.formatPart(cause.input)
      return {
        reason: isLong
          ? i18n.t('inputTrainer.feedback.holdTooLong', { duration, difference })
          : i18n.t('inputTrainer.feedback.holdTooShort', { duration, difference }),
        cue: isLong ? releaseSoonerCue(i18n, input) : holdLongerCue(i18n, input),
      }
    }
    case ATTEMPT_CAUSE_KIND.TURN_TOO_SLOW:
      return {
        reason: i18n.t('inputTrainer.feedback.motionTooSlow', { duration: formatFrames(i18n, cause.actual), allowed: cause.allowed }),
        cue: i18n.t(COMPLETE_MOTION_FASTER_CUE),
      }
    case ATTEMPT_CAUSE_KIND.FOLLOW_UP_MISSED: {
      if (cause.isDash) {
        return {
          reason: i18n.t('inputTrainer.feedback.tapsApart', { duration: formatFrames(i18n, cause.actual), allowed: cause.allowed }),
          cue: i18n.t('inputTrainer.feedback.cueSecondTapSooner'),
        }
      }
      return formatFollowUp(reachesLimit(cause), formatOffset(cause.actual, cause.allowed, i18n), i18n)
    }
    case ATTEMPT_CAUSE_KIND.CHARGE_TOO_SHORT: {
      const direction = formatDirectionRef(cause.input, context)
      return {
        reason: i18n.t('inputTrainer.feedback.chargeHeldShort', { direction, duration: formatFrames(i18n, cause.held) }),
        cue: i18n.t('inputTrainer.feedback.cueHoldAtLeast', { direction, required: formatFrames(i18n, cause.required) }),
      }
    }
    case ATTEMPT_CAUSE_KIND.MISSING_DIRECTION: {
      const name = directionName(cause.step, context)
      const raw = notation.formatPart(cause.step)
      if (cause.progress === DIRECTION_PROGRESS.REPEAT) {
        return { cue: i18n.t('inputTrainer.feedback.tapAgain', { direction: name ?? raw }) }
      }
      if (cause.progress === DIRECTION_PROGRESS.SKIPPED || name === undefined) {
        const direction = name ?? raw
        return {
          reason: i18n.t('inputTrainer.feedback.missingDirection', { direction }),
          cue: i18n.t('inputTrainer.feedback.cueIncludeDirection', { direction }),
        }
      }
      return {
        cue: cause.progress === DIRECTION_PROGRESS.START
          ? i18n.t('inputTrainer.feedback.startWithDirection', { direction: name })
          : i18n.t('inputTrainer.feedback.continueWithDirection', { direction: name }),
      }
    }
    case ATTEMPT_CAUSE_KIND.INCOMPLETE_MOTION: {
      const motion = notation.formatCommand({ stages: [{ directions: cause.directions }] })
      return {
        cue: cause.neededPresses
          ? i18n.t('inputTrainer.feedback.completeMotionBeforeButton', { motion, button: formatButtonNames(cause.neededPresses, context) })
          : i18n.t('inputTrainer.feedback.completeMotion', { motion }),
      }
    }
    case ATTEMPT_CAUSE_KIND.BUTTON_BEFORE_DIRECTION: {
      const button = notation.formatPart(...cause.buttons)
      const direction = formatDirectionRef(cause.step, context)
      return {
        reason: i18n.t('inputTrainer.feedback.buttonCameBeforeDirection', { button, direction }),
        cue: getButtonCue(cause.needed, cause.step, context),
      }
    }
    case ATTEMPT_CAUSE_KIND.MISSING_BUTTON: {
      const buttons = notation.formatCommand({ stages: [{ buttons: cause.events }] })
      if (cause.events.some(({ trigger }) => trigger !== BUTTON_TRIGGER_KIND.PRESS)) {
        return { cue: i18n.t('inputTrainer.feedback.nextInput', { buttons }) }
      }
      if (cause.events.some(({ groups }) => groups.some((group) => group.length >= MIN_CHORD_BUTTONS))) {
        return { cue: i18n.t('inputTrainer.feedback.pressButtonsTogether', { buttons }) }
      }
      if (!cause.afterMotion) return { cue: i18n.t('inputTrainer.feedback.pressButtonsNext', { buttons }) }
      return cause.isWrongMove
        ? { cue: i18n.t('inputTrainer.feedback.pressButtonsAfterMotion', { buttons }) }
        : {
          reason: i18n.t('inputTrainer.feedback.noButtonAfterMotion'),
          cue: i18n.t('inputTrainer.feedback.pressButtonsAfterMotion', { buttons }),
        }
    }
    case ATTEMPT_CAUSE_KIND.INPUT_TOO_SHORT: {
      const input = notation.formatPart(cause.unseen.input)
      const isRelease = cause.unseen.inputKind === INPUT_EDGE_KIND.BUTTON && cause.unseen.change === BUTTON_EDGE.RELEASE
      return {
        reason: describeUnseenInput(cause.unseen, context),
        cue: isRelease ? i18n.t('inputTrainer.feedback.cueReleaseLonger', { input }) : holdLongerCue(i18n, input),
      }
    }
    case ATTEMPT_CAUSE_KIND.EARLY_PRESS_FAILED: {
      const button = notation.formatPart(...cause.inputs)
      const duration = formatFrames(i18n, cause.framesEarly)
      return {
        reason: i18n.t('inputTrainer.feedback.buttonTooEarly', { button, duration }),
        cue: i18n.t('inputTrainer.feedback.cueWaitBeforeButton', { button }),
      }
    }
    case ATTEMPT_CAUSE_KIND.STARTED_BEFORE_GO:
      return {
        reason: i18n.t('inputTrainer.feedback.startedBeforeGo'),
        cue: i18n.t('inputTrainer.feedback.cueWaitForGo'),
      }
    case ATTEMPT_CAUSE_KIND.NO_INPUT:
      return {}
    case ATTEMPT_CAUSE_KIND.INPUT_NOT_COMPLETED:
      return {
        reason: i18n.t('inputTrainer.feedback.inputNotCompleted'),
        cue: getFollowGoalCue(context),
      }
  }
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

function getTitle(result: DrillResult, context: FeedbackContext): string {
  const { i18n } = context
  switch (result.reason) {
    case ATTEMPT_END_REASON.SUCCESS:
      return result.report?.grade ? i18n.t(GRADE_LABELS[result.report.grade]) : i18n.t('inputTrainer.feedback.success')
    case ATTEMPT_END_REASON.WRONG_MOVE: {
      const name = describeMoveName(result.command?.commandId, context)
      return name === undefined ? i18n.t('inputTrainer.feedback.gotOtherMove') : i18n.t('inputTrainer.feedback.gotNamedMove', { move: name })
    }
    case ATTEMPT_END_REASON.INPUT_NOT_COMPLETED:
      return i18n.t('inputTrainer.feedback.notRequiredInput')
    case ATTEMPT_END_REASON.SCORE_TOO_LOW:
      return i18n.t('inputTrainer.feedback.scoreTooLow')
    case ATTEMPT_END_REASON.EARLY_INPUT:
      return i18n.t(EARLY_INPUT_TITLE)
    case ATTEMPT_END_REASON.INCOMPLETE:
      return i18n.t('inputTrainer.feedback.timeRanOut')
    case ATTEMPT_END_REASON.NO_INPUT:
      return i18n.t('inputTrainer.feedback.noInput')
  }
}

function getMeta(result: DrillResult, cause: AttemptCause, context: FeedbackContext): string | undefined {
  const failedTries = result.report?.failedTries ?? 0
  const isNamedElsewhere = cause.kind === ATTEMPT_CAUSE_KIND.SUCCEEDED_AFTER_RETRY
    || (cause.kind === ATTEMPT_CAUSE_KIND.RULE_SCORE_TOO_LOW && cause.scoreCause?.kind === ATTEMPT_CAUSE_KIND.SUCCEEDED_AFTER_RETRY)
  const parts = [
    ...(result.reason === ATTEMPT_END_REASON.SUCCESS ? [describeDuration(result, context)] : []),
    ...(failedTries > 0 && !isNamedElsewhere ? [context.i18n.t('inputTrainer.feedback.tryNumber', { number: failedTries + FIRST_TRY_NUMBER })] : []),
  ]
  return parts.length > 0 ? parts.join(DETAIL_SEPARATOR) : undefined
}

function formatCloseCallReason({ cause }: CloseCall, context: FeedbackContext): string | undefined {
  const { i18n, notation } = context
  switch (cause.kind) {
    case ATTEMPT_CAUSE_KIND.BUTTON_TOO_LATE: {
      if (cause.buttons.length === 0) return i18n.t('inputTrainer.feedback.closeCall.button')
      const buttons = listButtons(cause.buttons, context)
      return cause.needed.pressed === undefined
        ? i18n.t('inputTrainer.feedback.closeCall.namedButtonRelease', { buttons })
        : i18n.t('inputTrainer.feedback.closeCall.namedButtons', { buttons })
    }
    case ATTEMPT_CAUSE_KIND.CHARGE_TO_BUTTON_LATE:
      return cause.buttons.length > 0
        ? i18n.t('inputTrainer.feedback.closeCall.namedButtonsAfterCharge', { buttons: listButtons(cause.buttons, context) })
        : i18n.t('inputTrainer.feedback.closeCall.buttonAfterCharge')
    case ATTEMPT_CAUSE_KIND.CANCEL_TOO_LATE:
      return i18n.t('inputTrainer.feedback.closeCall.cancel')
    case ATTEMPT_CAUSE_KIND.CHORD_TOO_WIDE:
      return i18n.t('inputTrainer.feedback.closeCall.chord', { buttons: listButtons(cause.buttons, context), duration: formatFrames(i18n, cause.actual) })
    case ATTEMPT_CAUSE_KIND.MOTION_STEP_TOO_SLOW: {
      const duration = formatFrames(i18n, cause.actual)
      return cause.from && cause.from === cause.to
        ? i18n.t('inputTrainer.feedback.closeCall.tapsApart', { duration })
        : i18n.t('inputTrainer.feedback.closeCall.motionStep', { from: notation.formatPart(cause.from), to: notation.formatPart(cause.to), duration })
    }
    case ATTEMPT_CAUSE_KIND.DOUBLE_TAP_HOLD_TOO_LONG:
      return i18n.t('inputTrainer.feedback.closeCall.doubleTapHold', { duration: formatFrames(i18n, cause.actual) })
    case ATTEMPT_CAUSE_KIND.DOUBLE_TAP_NEUTRAL_TOO_LONG:
      return i18n.t('inputTrainer.feedback.closeCall.doubleTapNeutral', { duration: formatFrames(i18n, cause.actual) })
    case ATTEMPT_CAUSE_KIND.HOLD_DURATION_MISSED:
      return i18n.t('inputTrainer.feedback.closeCall.holdDuration', { input: notation.formatPart(cause.input), duration: formatFrames(i18n, cause.actual) })
    case ATTEMPT_CAUSE_KIND.FOLLOW_UP_MISSED:
      return cause.isDash ? i18n.t('inputTrainer.feedback.closeCall.secondTap') : i18n.t('inputTrainer.feedback.closeCall.followUp')
    case ATTEMPT_CAUSE_KIND.TURN_TOO_SLOW:
      return i18n.t('inputTrainer.feedback.closeCall.turnDuration', { duration: formatFrames(i18n, cause.actual) })
    default:
      return undefined
  }
}

type AttemptFindings = { cause: AttemptCause; closeCalls: readonly CloseCall[]; badgeCloseCall?: CloseCall }

function getFindings(result: DrillResult, { drill }: FeedbackContext): AttemptFindings {
  const cause = getAttemptCause(result, drill)
  const closeCalls = getCloseCalls(result, drill)
  return { cause, closeCalls, badgeCloseCall: findBadgeCloseCall(cause, closeCalls, result.report) }
}

function getInspectorDetails(
  result: DrillResult,
  { cause, closeCalls, badgeCloseCall }: AttemptFindings,
  context: FeedbackContext,
): string[] {
  const { i18n, drill } = context
  const earlierCauses = getEarlierTryCauses(result, drill)
  const details: string[] = []
  if (cause.kind === ATTEMPT_CAUSE_KIND.STARTED_BEFORE_GO && cause.underlyingCause) {
    const summary = formatTrySummary(cause.underlyingCause, context)
    if (summary) details.push(summary)
  }
  if (result.beforeGo && cause.kind !== ATTEMPT_CAUSE_KIND.STARTED_BEFORE_GO) details.push(i18n.t('inputTrainer.feedback.startedBeforeGo'))
  for (const closeCall of closeCalls) {
    if (closeCall === badgeCloseCall) continue
    const summary = formatCloseCallReason(closeCall, context)
    if (summary) details.push(summary)
  }
  const earlyPresses = result.report ? getEarlyPresses(result.report) : []
  const badgeCauseKind = cause.kind === ATTEMPT_CAUSE_KIND.RULE_SCORE_TOO_LOW ? cause.scoreCause?.kind : cause.kind
  if (earlyPresses.length > 0) {
    const framesEarly = earlyPresses.map(({ framesEarly: frames }) => frames)
    if (result.report?.analysis.completed === true && badgeCauseKind !== ATTEMPT_CAUSE_KIND.IGNORED_EARLY_PRESS) {
      const summary = formatCause({
        kind: ATTEMPT_CAUSE_KIND.IGNORED_EARLY_PRESS,
        inputs: earlyPresses.at(-1)?.inputs ?? [],
        framesEarly,
      }, context).reason
      if (summary) details.push(summary)
    }
    if (framesEarly.length > 1) {
      details.push(i18n.t('inputTrainer.feedback.earlyPressFrames', { frames: framesEarly.join(EARLY_PRESS_OFFSET_SEPARATOR) }))
    }
  }
  const moveCameOut = result.reason === ATTEMPT_END_REASON.SUCCESS || result.reason === ATTEMPT_END_REASON.SCORE_TOO_LOW
  if (earlierCauses.length > 0) {
    earlierCauses.forEach((earlierCause, index) => {
      details.push(i18n.t('inputTrainer.feedback.failedTry', { number: index + FIRST_TRY_NUMBER, text: formatTrySummary(earlierCause, context) }))
    })
    const number = earlierCauses.length + FIRST_TRY_NUMBER
    if (moveCameOut) {
      details.push(i18n.t('inputTrainer.feedback.successfulTry', { number, text: describeDuration(result, context) }))
    } else {
      details.push(i18n.t('inputTrainer.feedback.failedTry', { number, text: formatTrySummary(cause, context) }))
    }
  }
  if (moveCameOut && result.report && result.report.extraButtons.length > 0 && badgeCauseKind !== ATTEMPT_CAUSE_KIND.EXTRA_BUTTONS) {
    const summary = formatCause(getExtraButtonsCause(result.report), context).reason
    if (summary) details.push(summary)
  }
  const shownUnseen = cause.kind === ATTEMPT_CAUSE_KIND.INPUT_TOO_SHORT ? cause.unseen : undefined
  for (const unseen of result.report?.unseenInputs ?? []) {
    if (unseen !== shownUnseen) details.push(describeUnseenInput(unseen, context))
  }
  return details
}

function hasSuccessWarning(result: DrillResult, closeCalls: readonly CloseCall[]): boolean {
  const { report } = result
  if (!report) return false
  return (report.grade !== undefined && WARNING_GRADES.has(report.grade))
    || (report.analysis.earlyInputs?.length ?? 0) > 0
    || report.failedTries > 0
    || report.extraButtons.length > 0
    || closeCalls.some((closeCall) => isCloseCallWarning(closeCall))
}

function getTone(result: DrillResult, closeCalls: readonly CloseCall[]): DrillFeedback['tone'] {
  if (result.reason !== ATTEMPT_END_REASON.SUCCESS) return FEEDBACK_TONE.FAILURE
  return hasSuccessWarning(result, closeCalls) ? FEEDBACK_TONE.WARNING : FEEDBACK_TONE.SUCCESS
}

export function getAttemptTone(result: DrillResult, { drill }: Pick<FeedbackContext, 'drill'>): DrillFeedback['tone'] {
  return getTone(result, getCloseCalls(result, drill))
}

function getBadge(result: DrillResult, { cause, closeCalls, badgeCloseCall }: AttemptFindings, context: FeedbackContext): DrillFeedback {
  const causeMessage = formatCause(cause, context)
  const message = badgeCloseCall
    ? { reason: formatCloseCallReason(badgeCloseCall, context), cue: causeMessage.cue ?? formatCause(badgeCloseCall.cause, context).cue }
    : causeMessage
  return { tone: getTone(result, closeCalls), title: getTitle(result, context), meta: getMeta(result, cause, context), ...message }
}

export function getAttemptReview(result: DrillResult, context: FeedbackContext): AttemptReview {
  const findings = getFindings(result, context)
  return {
    cause: findings.cause,
    evidenceCause: findings.badgeCloseCall?.cause ?? findings.cause,
    badge: getBadge(result, findings, context),
    details: getInspectorDetails(result, findings, context),
  }
}

export function getAttemptFeedback(result: DrillResult, context: FeedbackContext): DrillFeedback {
  return getBadge(result, getFindings(result, context), context)
}

export function getLiveFeedback(report: InputQualityReport | undefined, context: FeedbackContext): DrillFeedback | undefined {
  if (!report || report.completed) return undefined
  const { i18n, drill } = context
  const early = getEarlyPresses(report).at(-1)
  if (early) {
    return {
      tone: FEEDBACK_TONE.WARNING,
      title: i18n.t(EARLY_INPUT_TITLE),
      ...formatCause(toEarlyPressCause(early), context),
      cue: i18n.t(PRESS_AGAIN_HINT),
    }
  }
  const missedTap = getMissedTap(report)
  if (missedTap) {
    return {
      tone: FEEDBACK_TONE.WARNING,
      title: i18n.t('inputTrainer.feedback.tooShort'),
      reason: describeUnseenInput(missedTap, context),
      cue: i18n.t(PRESS_AGAIN_HINT),
    }
  }
  const miss = hasOnlyDirections(drill.goal) ? report.analysis.missed?.at(-1) : undefined
  const missCause = miss && getMissCause(miss, { drill, subject: MISS_SUBJECT.MOVE })
  if (!missCause) return undefined
  return { tone: FEEDBACK_TONE.WARNING, title: i18n.t('inputTrainer.feedback.tryAgain'), ...formatCause(missCause, context) }
}
