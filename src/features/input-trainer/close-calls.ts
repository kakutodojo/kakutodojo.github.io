import { SEQUENCE_CHECK } from '@/engine/implementations/2d/sequence/checks'
import { ATTEMPT_END_REASON } from '@/engine/implementations/game-modes/input-exercise'
import type { CheckedLimit, TickSpan } from '@/engine/observers/input-analysis'
import { GRADE_DRIVER, type InputQualityReport } from '@/engine/observers/input-quality'
import { ATTEMPT_CAUSE_KIND, getMissCause, MISS_SUBJECT, type AttemptCause, type CauseDrillContext } from './attempt-cause'
import type { DrillResult } from './drill-session'

const TIGHTEST_SPLIT_CHORD_FRAMES = 1

export type CloseCall = { stage: number; cause: AttemptCause }

function sameSpan(first: TickSpan | undefined, second: TickSpan | undefined): boolean {
  return first !== undefined && second !== undefined && first.startTick === second.startTick && first.endTick === second.endTick
}

export function getCloseCalls({ reason, report }: DrillResult, drill: CauseDrillContext): CloseCall[] {
  if (reason !== ATTEMPT_END_REASON.SUCCESS) return []
  const { limits = [], gradings = [] } = report?.analysis ?? {}
  // Some drills reward the slowest valid turn.
  const isWanted = ({ check, stage, allowed }: CheckedLimit) => check === SEQUENCE_CHECK.TURN_DURATION
    && gradings.some(({ stage: gradedStage, motion }) => gradedStage === stage && motion !== undefined && motion.perfect >= allowed)
  const atLimit = limits.filter((limit) => limit.actual === limit.allowed && limit.allowed > limit.tightest && !isWanted(limit))
  const deduped = atLimit.filter((limit) => (
    limit.check !== SEQUENCE_CHECK.CHARGE_TO_BUTTON
    || !atLimit.some((other) => other.check === SEQUENCE_CHECK.BUTTON_WINDOW && other.stage === limit.stage && other.tick === limit.tick)
  ))
  return deduped.flatMap((limit) => {
    const cause = getMissCause(limit, { drill, subject: MISS_SUBJECT.BUTTON })
    return cause ? [{ stage: limit.stage, cause }] : []
  })
}

export function isCloseCallWarning({ cause }: CloseCall): boolean {
  return cause.kind !== ATTEMPT_CAUSE_KIND.CHORD_TOO_WIDE || cause.allowed > TIGHTEST_SPLIT_CHORD_FRAMES
}

export function findBadgeCloseCall(
  cause: AttemptCause,
  closeCalls: readonly CloseCall[],
  report: InputQualityReport | undefined,
): CloseCall | undefined {
  if (cause.kind === ATTEMPT_CAUSE_KIND.PERFECT) return closeCalls[0]
  const driverStage = report?.gradeDriver?.kind === GRADE_DRIVER.PART ? report.gradeDriver.stage : undefined
  const onStage = driverStage === undefined ? closeCalls : closeCalls.filter(({ stage }) => stage === driverStage)
  const find = (isSameFlaw: (miss: AttemptCause) => boolean) => onStage.find((closeCall) => isSameFlaw(closeCall.cause))
  switch (cause.kind) {
    case ATTEMPT_CAUSE_KIND.BUTTON_TIMING:
      return (cause.offsetFrames > 0
        ? find(({ kind }) => kind === ATTEMPT_CAUSE_KIND.BUTTON_TOO_LATE || kind === ATTEMPT_CAUSE_KIND.CHARGE_TO_BUTTON_LATE)
        : undefined)
        ?? find((miss) => miss.kind === ATTEMPT_CAUSE_KIND.CHORD_TOO_WIDE && miss.actual === Math.abs(cause.offsetFrames))
    case ATTEMPT_CAUSE_KIND.CHORD_SPREAD:
      return find(({ kind }) => kind === ATTEMPT_CAUSE_KIND.CHORD_TOO_WIDE)
    case ATTEMPT_CAUSE_KIND.SLOW_TRANSITION:
      return cause.offsetFrames > 0
        ? find((miss) => (
          miss.kind === ATTEMPT_CAUSE_KIND.MOTION_STEP_TOO_SLOW
          && (sameSpan(miss.evidence, cause.evidence) || (miss.from === cause.from && miss.to === cause.to))
        )) ?? find(({ kind }) => kind === ATTEMPT_CAUSE_KIND.TURN_TOO_SLOW)
        : undefined
    case ATTEMPT_CAUSE_KIND.LATE_REPEATED_TAP:
      return cause.offsetFrames > 0
        ? find((miss) => miss.kind === ATTEMPT_CAUSE_KIND.DOUBLE_TAP_NEUTRAL_TOO_LONG || (miss.kind === ATTEMPT_CAUSE_KIND.FOLLOW_UP_MISSED && miss.isDash))
        : undefined
    case ATTEMPT_CAUSE_KIND.HOLD_LENGTH:
      return cause.offsetFrames > 0
        ? find((miss) => (
          (miss.kind === ATTEMPT_CAUSE_KIND.DOUBLE_TAP_HOLD_TOO_LONG && miss.step === cause.input)
          || (miss.kind === ATTEMPT_CAUSE_KIND.HOLD_DURATION_MISSED && miss.input === cause.input)
        ))
        : undefined
    case ATTEMPT_CAUSE_KIND.FOLLOW_UP_TIMING:
      return cause.offsetFrames > 0 ? find(({ kind }) => kind === ATTEMPT_CAUSE_KIND.FOLLOW_UP_MISSED) : undefined
    case ATTEMPT_CAUSE_KIND.LATE_CANCEL:
      return find(({ kind }) => kind === ATTEMPT_CAUSE_KIND.CANCEL_TOO_LATE)
    default:
      return undefined
  }
}
