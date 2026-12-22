import { isNeutralDirection } from '@/engine'
import { DISALLOWED_INPUT_COUNTS, SEQUENCE_CHECK } from '../checks'
import { DIRECTION_PATTERN_KIND } from '../command'
import { getDirections } from '../matched-inputs'
import { findPreviousSample, findSampleIndex, getDirectionStep } from '../samples'
import type { CandidateMatch, ConstraintResult, MatchConstraint, MatchContext } from '../types'

type DoubleTap = { firstTick: number; secondTick: number; maxFrames: number }

function findDoubleTaps({ command, stages }: CandidateMatch): DoubleTap[] {
  return stages.flatMap((stage, stageIndex) => {
    const { directions: pattern, doubleTapFrames: maxFrames } = command.stages[stageIndex] ?? {}
    if (maxFrames === undefined) return []
    const directions = getDirections(stage.matched)
    const isSecondTap = pattern?.kind === DIRECTION_PATTERN_KIND.TAP
    const taps = isSecondTap ? [...getDirections(stages[stageIndex - 1]?.matched ?? []), ...directions] : directions
    return taps.flatMap(({ startTick: secondTick }, index) => {
      const previous = taps[index - 1]
      return previous ? [{ firstTick: previous.startTick, secondTick, maxFrames }] : []
    })
  })
}

function checkDoubleTap({ firstTick, secondTick, maxFrames }: DoubleTap, { player: { inputHistory }, minSampleTick }: MatchContext): ConstraintResult {
  const startIndex = findSampleIndex(inputHistory, firstTick)
  const endIndex = findSampleIndex(inputHistory, secondTick)
  const samples = startIndex >= 0 && endIndex >= 0
    ? inputHistory.slice(startIndex, endIndex)
    : inputHistory.filter(({ tick }) => tick >= firstTick && tick < secondTick)
  const [first] = samples
  if (!first) return { ok: true }
  const before = firstTick > minSampleTick ? findPreviousSample(inputHistory, firstTick) : undefined
  const tapStep = getDirectionStep(first.direction, first.facing)
  const neutralIndex = samples.findIndex(({ direction }) => isNeutralDirection(direction))
  const isDirect = samples.every(({ direction, facing }, index) => (
    index < neutralIndex ? getDirectionStep(direction, facing) === tapStep : isNeutralDirection(direction)
  ))
  if ((before && !isNeutralDirection(before.direction)) || !isDirect) {
    return { ok: false, check: SEQUENCE_CHECK.DOUBLE_TAP_DIRECTION, ...DISALLOWED_INPUT_COUNTS }
  }
  const longest = Math.max(neutralIndex, samples.length - neutralIndex)
  return longest <= maxFrames ? { ok: true } : { ok: false, actual: longest, allowed: maxFrames }
}

export const doubleTapConstraint: MatchConstraint = {
  id: SEQUENCE_CHECK.DOUBLE_TAP,
  appliesTo(command) {
    return command.stages.some(({ doubleTapFrames }) => doubleTapFrames !== undefined)
  },
  check(candidate, context) {
    for (const doubleTap of findDoubleTaps(candidate)) {
      const result = checkDoubleTap(doubleTap, context)
      if (!result.ok) return result
    }
    return { ok: true }
  },
}
