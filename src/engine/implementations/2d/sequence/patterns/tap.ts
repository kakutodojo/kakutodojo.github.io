import { isNeutralDirection, MATCHED_INPUT_KIND, type MatchedInput } from '@/engine'
import { DISALLOWED_INPUT_COUNTS, SEQUENCE_CHECK } from '../checks'
import { DIRECTION_PATTERN_KIND, INPUT_EDGE_FRAMES, type DirectionPattern, type DirectionPatternMap } from '../command'
import type { DirectionPatternMatcher, MatchContext, SampleWindow, StageMatch, StageMatchResult, StageMiss } from '../types'
import { findPreviousSample, findSampleIndex, getContiguousRunEndIndex, getDirectionStep } from '../samples'
import { isDirectionStep } from '../validation'

type TapPattern = DirectionPatternMap[typeof DIRECTION_PATTERN_KIND.TAP]

function matchTapPattern(
  pattern: TapPattern,
  window: SampleWindow,
  context: MatchContext,
): StageMatchResult {
  const matches: StageMatch[] = []
  const misses: StageMiss[] = []
  const isTapStep = (entry: SampleWindow['samples'][number]) => getDirectionStep(entry.direction, entry.facing) === pattern.step
  const { fromTick, currentTick, requiredEndTick, command, stageIndex, previousStageEndTick = fromTick } = context
  const lastTick = previousStageEndTick + (command.stages[stageIndex]?.maxGapFromPrevious ?? 0)
  const firstIndex = findSampleIndex(window.samples, requiredEndTick ?? fromTick)
  const lastIndex = requiredEndTick === undefined ? window.samples.length - 1 : firstIndex
  if (firstIndex < 0 && (requiredEndTick !== undefined || fromTick > window.toTick)) return { matches }
  for (let index = Math.max(0, firstIndex); index <= lastIndex; index += 1) {
    const sample = window.samples[index]
    if (!sample || sample.tick < fromTick || sample.tick > currentTick) continue
    if (!isTapStep(sample)) continue
    const previous = index > 0 ? window.samples[index - 1] : findPreviousSample(window.allSamples, sample.tick)
    if (previous && previous.tick === sample.tick - 1 && isTapStep(previous)) continue
    const runEnd = getContiguousRunEndIndex(window.samples, index, isTapStep)
    const runEndTick = window.samples[runEnd]?.tick ?? sample.tick
    const entry: MatchedInput = {
      kind: MATCHED_INPUT_KIND.DIRECTION,
      stage: stageIndex,
      step: pattern.step,
      tick: sample.tick,
      durationFrames: runEndTick - sample.tick + 1,
    }
    if (pattern.fromNeutral && previous && !isNeutralDirection(previous.direction)) {
      if (sample.tick <= lastTick) misses.push({ check: SEQUENCE_CHECK.DOUBLE_TAP_DIRECTION, tick: sample.tick, ...DISALLOWED_INPUT_COUNTS, matched: [entry] })
      continue
    }
    matches.push({
      matched: [entry],
      startTick: sample.tick,
      endTick: sample.tick,
      readerData: { patternKind: DIRECTION_PATTERN_KIND.TAP },
    })
  }
  return { matches, misses: misses.length > 0 ? misses : undefined }
}

function alwaysEndsOn(pattern: DirectionPattern, step: TapPattern['step']): boolean {
  if (pattern.kind === DIRECTION_PATTERN_KIND.TAP) return pattern.step === step
  if (pattern.kind === DIRECTION_PATTERN_KIND.ALTERNATIVES) return pattern.patterns.every((alternative) => alwaysEndsOn(alternative, step))
  if (pattern.kind !== DIRECTION_PATTERN_KIND.SEQUENCE) return false
  const accepts = pattern.steps.at(-1)?.accepts
  return Array.isArray(accepts) && accepts.every((accepted) => accepted === step)
}

export const tapPatternMatcher: DirectionPatternMatcher<TapPattern> = {
  kind: DIRECTION_PATTERN_KIND.TAP,
  validate(pattern, commandId) {
    if (!isDirectionStep(pattern.step)) throw new Error(`Command “${commandId}” has an invalid tap direction.`)
    return { kind: DIRECTION_PATTERN_KIND.TAP, step: pattern.step, fromNeutral: pattern.fromNeutral === true ? true : undefined }
  },
  match: matchTapPattern,
  describe(pattern) {
    return { pattern: pattern.kind, steps: [{ accepts: [pattern.step] }] }
  },
  requiredHistoryFrames() {
    return 0
  },
  idealFrames() {
    return INPUT_EDGE_FRAMES
  },
  needsReleaseAfter({ step }, previous) {
    return alwaysEndsOn(previous, step)
  },
}
