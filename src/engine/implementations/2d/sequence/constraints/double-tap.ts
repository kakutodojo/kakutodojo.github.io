import { isNeutralDirection } from '@/engine'
import { toTickSpan } from '@/engine/observers/input-analysis'
import { DISALLOWED_INPUT_COUNTS, SEQUENCE_CHECK } from '../checks'
import { DIRECTION_PATTERN_KIND } from '../command'
import { toLimit } from '../limits'
import { getDirections } from '../matched-inputs'
import { findPreviousSample, findSampleIndex, getDirectionStep } from '../samples'
import type { CandidateMatch, ConstraintResult, MatchConstraint, MatchContext } from '../types'

const DOUBLE_TAP_CONSTRAINT_ID = 'double-tap'
const MIN_DOUBLE_TAP_FRAMES = 1

type DoubleTap = { firstTick: number; secondTick: number; maxFrames: number }

function findDoubleTaps({ command, stages }: CandidateMatch, stageIndex: number): DoubleTap[] {
  const { directions: pattern, doubleTapFrames: maxFrames } = command.stages[stageIndex] ?? {}
  if (maxFrames === undefined) return []
  const directions = getDirections(stages[stageIndex]?.matched ?? [])
  const isSecondTap = pattern?.kind === DIRECTION_PATTERN_KIND.TAP
  const taps = isSecondTap ? [...getDirections(stages[stageIndex - 1]?.matched ?? []), ...directions] : directions
  return taps.flatMap(({ startTick: secondTick }, index) => {
    const previous = taps[index - 1]
    return previous ? [{ firstTick: previous.startTick, secondTick, maxFrames }] : []
  })
}

type DoubleTapMeasurement =
  | { strayTick: number }
  | { tapStep: ReturnType<typeof getDirectionStep>; holdFrames: number; neutralFrames: number }

function measureDoubleTap({ firstTick, secondTick }: DoubleTap, { player: { inputHistory }, minSampleTick }: MatchContext): DoubleTapMeasurement | undefined {
  const startIndex = findSampleIndex(inputHistory, firstTick)
  const endIndex = findSampleIndex(inputHistory, secondTick)
  const samples = startIndex >= 0 && endIndex >= 0
    ? inputHistory.slice(startIndex, endIndex)
    : inputHistory.filter(({ tick }) => tick >= firstTick && tick < secondTick)
  const [first] = samples
  if (!first) return undefined
  const before = firstTick > minSampleTick ? findPreviousSample(inputHistory, firstTick) : undefined
  const tapStep = getDirectionStep(first.direction, first.facing)
  const neutralIndex = samples.findIndex(({ direction }) => isNeutralDirection(direction))
  const stray = before && !isNeutralDirection(before.direction) ? before : samples.find(({ direction, facing }, index) => (
    neutralIndex < 0 || index < neutralIndex ? getDirectionStep(direction, facing) !== tapStep : !isNeutralDirection(direction)
  ))
  if (stray || neutralIndex < 0) return { strayTick: stray?.tick ?? secondTick }
  return { tapStep, holdFrames: neutralIndex, neutralFrames: samples.length - neutralIndex }
}

function checkDoubleTap(doubleTap: DoubleTap, context: MatchContext): ConstraintResult {
  const { firstTick, secondTick, maxFrames } = doubleTap
  const measured = measureDoubleTap(doubleTap, context)
  if (!measured) return { ok: true }
  if ('strayTick' in measured) {
    return { ok: false, check: SEQUENCE_CHECK.DOUBLE_TAP_DIRECTION, ...DISALLOWED_INPUT_COUNTS, span: toTickSpan(measured.strayTick) }
  }
  const { tapStep, holdFrames, neutralFrames } = measured
  if (holdFrames > maxFrames) {
    return { ok: false, check: SEQUENCE_CHECK.DOUBLE_TAP_HOLD, actual: holdFrames, allowed: maxFrames, inputs: { direction: tapStep }, span: { startTick: firstTick, endTick: firstTick + holdFrames - 1 } }
  }
  if (neutralFrames > maxFrames) {
    return { ok: false, check: SEQUENCE_CHECK.DOUBLE_TAP_NEUTRAL, actual: neutralFrames, allowed: maxFrames, inputs: { direction: tapStep }, span: toTickSpan(secondTick) }
  }
  return { ok: true }
}

export const doubleTapConstraint: MatchConstraint = {
  id: DOUBLE_TAP_CONSTRAINT_ID,
  appliesTo(command) {
    return command.stages.some(({ doubleTapFrames }) => doubleTapFrames !== undefined)
  },
  measureLimits(candidate, stageIndex, context) {
    return findDoubleTaps(candidate, stageIndex).flatMap((doubleTap) => {
      const measured = measureDoubleTap(doubleTap, context)
      if (!measured || 'strayTick' in measured) return []
      const { firstTick, secondTick, maxFrames: allowed } = doubleTap
      const { tapStep, holdFrames, neutralFrames } = measured
      const inputs = { direction: tapStep }
      const holdEndTick = firstTick + holdFrames - 1
      return [
        toLimit({ check: SEQUENCE_CHECK.DOUBLE_TAP_HOLD, tick: holdEndTick, actual: holdFrames, allowed, inputs, span: { startTick: firstTick, endTick: holdEndTick } }, MIN_DOUBLE_TAP_FRAMES),
        toLimit({ check: SEQUENCE_CHECK.DOUBLE_TAP_NEUTRAL, tick: secondTick, actual: neutralFrames, allowed, inputs }, MIN_DOUBLE_TAP_FRAMES),
      ]
    })
  },
  check(candidate, context) {
    for (const doubleTap of candidate.stages.flatMap((_, stageIndex) => findDoubleTaps(candidate, stageIndex))) {
      const result = checkDoubleTap(doubleTap, context)
      if (!result.ok) return result
    }
    return { ok: true }
  },
}
