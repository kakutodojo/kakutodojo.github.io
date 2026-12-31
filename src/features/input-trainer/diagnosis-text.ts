import type { I18n, MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import { formatAverageFrames, formatDecimal, formatMilliseconds } from '@/i18n/format'
import { formatButtonNames, formatCause, formatDirectionRef, type FeedbackContext } from './drill-feedback'
import {
  CONSISTENCY_METRIC_KIND,
  DIAGNOSIS_CAUSE_GROUP,
  DIAGNOSIS_SCOPE,
  type ConsistencyMetric,
  type DiagnosisCauseGroup,
  type SessionDiagnosis,
} from './session-diagnosis'

const WHOLE_FRAME_DECIMAL_PLACES = 0

const CAUSE_GROUP_LABELS: Readonly<Record<DiagnosisCauseGroup, MessageDescriptor>> = {
  [DIAGNOSIS_CAUSE_GROUP.LATE_BUTTON]: msg({ id: 'inputTrainer.diagnosis.cause.lateButton' }),
  [DIAGNOSIS_CAUSE_GROUP.EARLY_BUTTON]: msg({ id: 'inputTrainer.diagnosis.cause.earlyButton' }),
  [DIAGNOSIS_CAUSE_GROUP.CHORD_SPREAD]: msg({ id: 'inputTrainer.diagnosis.cause.chordSpread' }),
  [DIAGNOSIS_CAUSE_GROUP.SLOW_MOTION]: msg({ id: 'inputTrainer.diagnosis.cause.slowMotion' }),
  [DIAGNOSIS_CAUSE_GROUP.EARLY_TRANSITION]: msg({ id: 'inputTrainer.diagnosis.cause.earlyTransition' }),
  [DIAGNOSIS_CAUSE_GROUP.SKIPPED_DIRECTION]: msg({ id: 'inputTrainer.diagnosis.cause.skippedDirection' }),
  [DIAGNOSIS_CAUSE_GROUP.INCOMPLETE_MOTION]: msg({ id: 'inputTrainer.diagnosis.cause.incompleteMotion' }),
  [DIAGNOSIS_CAUSE_GROUP.MISSING_BUTTON]: msg({ id: 'inputTrainer.diagnosis.cause.missingButton' }),
  [DIAGNOSIS_CAUSE_GROUP.HOLD_TOO_SHORT]: msg({ id: 'inputTrainer.diagnosis.cause.holdTooShort' }),
  [DIAGNOSIS_CAUSE_GROUP.HOLD_TOO_LONG]: msg({ id: 'inputTrainer.diagnosis.cause.holdTooLong' }),
  [DIAGNOSIS_CAUSE_GROUP.BUTTON_RELEASED_TOO_EARLY]: msg({ id: 'inputTrainer.diagnosis.cause.buttonReleasedTooEarly' }),
  [DIAGNOSIS_CAUSE_GROUP.LATE_CANCEL]: msg({ id: 'inputTrainer.diagnosis.cause.lateCancel' }),
  [DIAGNOSIS_CAUSE_GROUP.DOUBLE_TAP_HOLD_TOO_LONG]: msg({ id: 'inputTrainer.diagnosis.cause.doubleTapHoldTooLong' }),
  [DIAGNOSIS_CAUSE_GROUP.LATE_SECOND_TAP]: msg({ id: 'inputTrainer.diagnosis.cause.lateSecondTap' }),
  [DIAGNOSIS_CAUSE_GROUP.EARLY_SECOND_TAP]: msg({ id: 'inputTrainer.diagnosis.cause.earlySecondTap' }),
  [DIAGNOSIS_CAUSE_GROUP.DOUBLE_TAP_STRAY_DIRECTION]: msg({ id: 'inputTrainer.diagnosis.cause.doubleTapStrayDirection' }),
  [DIAGNOSIS_CAUSE_GROUP.FOLLOW_UP_TOO_LATE]: msg({ id: 'inputTrainer.diagnosis.cause.followUpTooLate' }),
  [DIAGNOSIS_CAUSE_GROUP.EARLY_PRESS]: msg({ id: 'inputTrainer.diagnosis.cause.earlyPress' }),
  [DIAGNOSIS_CAUSE_GROUP.INPUT_TOO_SHORT]: msg({ id: 'inputTrainer.diagnosis.cause.inputTooShort' }),
  [DIAGNOSIS_CAUSE_GROUP.MOVE_PRIORITY_CLASH]: msg({ id: 'inputTrainer.diagnosis.cause.movePriorityClash' }),
  [DIAGNOSIS_CAUSE_GROUP.WRONG_CHOSEN_INPUT]: msg({ id: 'inputTrainer.diagnosis.cause.wrongChosenInput' }),
  [DIAGNOSIS_CAUSE_GROUP.NEEDED_RETRY]: msg({ id: 'inputTrainer.diagnosis.cause.neededRetry' }),
  [DIAGNOSIS_CAUSE_GROUP.EXTRA_BUTTONS]: msg({ id: 'inputTrainer.diagnosis.cause.extraButtons' }),
  [DIAGNOSIS_CAUSE_GROUP.CLOSE_CALL]: msg({ id: 'inputTrainer.diagnosis.cause.closeCall' }),
  [DIAGNOSIS_CAUSE_GROUP.STARTED_BEFORE_GO]: msg({ id: 'inputTrainer.diagnosis.cause.startedBeforeGo' }),
  [DIAGNOSIS_CAUSE_GROUP.NO_INPUT]: msg({ id: 'inputTrainer.diagnosis.cause.noInput' }),
  [DIAGNOSIS_CAUSE_GROUP.INPUT_NOT_COMPLETED]: msg({ id: 'inputTrainer.diagnosis.cause.inputNotCompleted' }),
}

type DiagnosisCauseItem = {
  group: DiagnosisCauseGroup
  label: string
  count: number
  attemptIndex: number
}

type SessionDiagnosisText = {
  headline: string
  cue?: string
  primaryAttemptIndex?: number
  otherCauses: readonly DiagnosisCauseItem[]
  consistency?: string
}

function formatRange({ kind, average, min, max, count }: ConsistencyMetric, i18n: I18n) {
  if (kind === CONSISTENCY_METRIC_KIND.BUTTON_GAP) {
    return { average: formatMilliseconds(i18n, average), min: formatMilliseconds(i18n, min), max: formatMilliseconds(i18n, max), count }
  }
  const sizes = { average: formatAverageFrames(i18n, Math.abs(average)), count }
  if (min < 0 && max > 0) {
    return {
      ...sizes,
      min: i18n.t('inputTrainer.diagnosis.consistency.framesBefore', { count: Math.abs(min) }),
      max: i18n.t('inputTrainer.diagnosis.consistency.framesAfter', { count: max }),
    }
  }
  const [smallest, largest] = max > 0 ? [min, max] : [-max, -min]
  return {
    ...sizes,
    min: formatDecimal(i18n, smallest, WHOLE_FRAME_DECIMAL_PLACES),
    max: formatDecimal(i18n, largest, WHOLE_FRAME_DECIMAL_PLACES),
  }
}

function formatCauseGroupLabel(group: DiagnosisCauseGroup, i18n: I18n): string {
  return i18n.t(CAUSE_GROUP_LABELS[group])
}

function formatConsistency(metric: ConsistencyMetric, context: FeedbackContext): string {
  const { i18n, drill } = context
  const { average, min, max, count } = formatRange(metric, i18n)
  switch (metric.kind) {
    case CONSISTENCY_METRIC_KIND.CANCEL_LENGTH:
      return i18n.t('inputTrainer.diagnosis.consistency.cancelLength', { move: drill.cancelledMoveName ?? '', average, min, max, count })
    case CONSISTENCY_METRIC_KIND.CHARGE_HOLD:
      return i18n.t('inputTrainer.diagnosis.consistency.chargeHold', { input: formatDirectionRef(metric.input, context), average, min, max, count })
    case CONSISTENCY_METRIC_KIND.BUTTON_GAP:
      return i18n.t('inputTrainer.diagnosis.consistency.buttonGap', { average, min, max, count })
    case CONSISTENCY_METRIC_KIND.BUTTON_AFTER_DIRECTION: {
      const button = formatButtonNames(metric.buttonEvents, context)
      if (metric.direction !== undefined) {
        const direction = formatDirectionRef(metric.direction, context)
        return metric.average < 0
          ? i18n.t('inputTrainer.diagnosis.consistency.buttonBeforeNamedDirection', { button, direction, average, min, max, count })
          : i18n.t('inputTrainer.diagnosis.consistency.buttonAfterNamedDirection', { button, direction, average, min, max, count })
      }
      return metric.average < 0
        ? i18n.t('inputTrainer.diagnosis.consistency.buttonBeforeLastDirection', { button, average, min, max, count })
        : i18n.t('inputTrainer.diagnosis.consistency.buttonAfterLastDirection', { button, average, min, max, count })
    }
    case CONSISTENCY_METRIC_KIND.FOLLOW_UP_GAP:
      return i18n.t('inputTrainer.diagnosis.consistency.followUpGap', { average, min, max, count })
    case CONSISTENCY_METRIC_KIND.MOTION_LENGTH:
      return i18n.t('inputTrainer.diagnosis.consistency.motionLength', { average, min, max, count })
  }
}

function formatHeadline(diagnosis: SessionDiagnosis, i18n: I18n): string {
  const { scope, scopedAttempts, primaryCause } = diagnosis
  if (primaryCause?.group === DIAGNOSIS_CAUSE_GROUP.CLOSE_CALL) {
    return i18n.t('inputTrainer.diagnosis.recurringCloseCall', { count: primaryCause.count, total: scopedAttempts })
  }
  if (primaryCause) {
    const cause = formatCauseGroupLabel(primaryCause.group, i18n)
    if (scope === DIAGNOSIS_SCOPE.SUCCESSES) {
      return i18n.t('inputTrainer.diagnosis.recurringSuccessIssue', { cause, count: primaryCause.count, total: scopedAttempts })
    }
    return scopedAttempts === 1
      ? i18n.t('inputTrainer.diagnosis.singleMissCause', { cause })
      : i18n.t('inputTrainer.diagnosis.recurringMissCause', { cause, count: primaryCause.count, total: scopedAttempts })
  }
  if (scope === DIAGNOSIS_SCOPE.MISSES) {
    return i18n.t('inputTrainer.diagnosis.noRecurringMiss', { total: scopedAttempts })
  }
  return i18n.t('inputTrainer.diagnosis.noRecurringIssue', { total: scopedAttempts })
}

export function describeSessionDiagnosis(diagnosis: SessionDiagnosis, context: FeedbackContext): SessionDiagnosisText {
  const { i18n } = context
  const { primaryCause, otherCauses, consistency } = diagnosis
  return {
    headline: formatHeadline(diagnosis, i18n),
    cue: primaryCause && formatCause(primaryCause.representativeCause, context).cue,
    primaryAttemptIndex: primaryCause?.representativeIndex,
    otherCauses: otherCauses.map(({ group, count, representativeIndex }) => ({
      group,
      label: formatCauseGroupLabel(group, i18n),
      count,
      attemptIndex: representativeIndex,
    })),
    consistency: consistency && formatConsistency(consistency, context),
  }
}
