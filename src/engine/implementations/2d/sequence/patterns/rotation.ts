import { MATCHED_INPUT_KIND, type MatchedInput } from '@/engine'
import { DIRECTION_PATTERN_KIND, INPUT_EDGE_FRAMES, MIN_ROTATION_DIRECTIONS, type RotationPattern, type TurnRoute } from '../command'
import type { DirectionPatternMatcher, MatchContext, SampleWindow, StageLimit, StageMatch, StageMatchResult, StageMiss } from '../types'
import { SEQUENCE_CHECK } from '../checks'
import { toLimit, toTurnLimits } from '../limits'
import { DIRECTION_STEP, type DirectionStep } from '../../directions'
import {
  getContiguousRunEndIndex,
  getDirectionStep,
  getRelativeStepIndex,
  HALF_RING,
} from '../samples'
import { CARDINALS_PER_ROTATION, CLOCKWISE, COUNTER_CLOCKWISE, countCardinals, getSignedRingDelta, RING_STEPS_PER_CARDINAL } from '../ring'
import { countsAsSameDirection, readTurn, type DirectionSet } from '../route-marks'
import { isDirectionStep, readFrames, readOptionalFrames } from '../validation'

const NO_DIRECTION_SIGN = 0
// A half turn makes the rotation direction ambiguous.
const MAX_RING_STEPS_PER_SAMPLE = HALF_RING - 1

type RotationRingEntry = {
  step: DirectionStep
  onsetTick: number
  durationFrames: number
}

type RotationAttempt = {
  result: StageMatchResult
  nextOpeningTick?: number
}

function countShortestDirections({ minDirections, rotations, directionSets, lastTurnDirections }: RotationPattern): number {
  if (directionSets) {
    const turnDirections = Math.min(...directionSets.map((set) => set.length))
    return (rotations - 1) * turnDirections + (lastTurnDirections ?? turnDirections)
  }
  const ringSteps = (rotations * CARDINALS_PER_ROTATION - 1) * RING_STEPS_PER_CARDINAL
  return Math.max(minDirections, Math.ceil(ringSteps / MAX_RING_STEPS_PER_SAMPLE) + 1)
}

function toMatchedEntries(stage: number, ringEntries: readonly RotationRingEntry[]): MatchedInput[] {
  return ringEntries.map((entry, index) => {
    const previous = index > 0 ? ringEntries[index - 1] : undefined
    return {
      kind: MATCHED_INPUT_KIND.DIRECTION,
      stage,
      step: entry.step,
      tick: entry.onsetTick,
      durationFrames: entry.durationFrames,
      gapFromPrevious: previous && entry.onsetTick - previous.onsetTick,
    }
  })
}

function matchRotationFrom(
  pattern: RotationPattern,
  window: SampleWindow,
  context: MatchContext,
  openingTick: number,
): RotationAttempt {
  const ringEntries: RotationRingEntry[] = []
  const stepLimits: StageLimit[] = []
  const matches: StageMatch[] = []
  let directionSign = NO_DIRECTION_SIGN
  let totalProgress = 0
  let firstRingIndex: number | undefined
  let previousStep: DirectionStep | undefined
  let previousRingIndex: number | undefined
  let stepGapOriginTick: number | undefined
  let nextOpeningTick: number | undefined
  let openingEndTick: number | undefined
  // Later steps cannot invalidate a completed turn.
  let limits: StageLimit[] | undefined

  for (let index = 0; index < window.samples.length; index += 1) {
    const sample = window.samples[index]
    if (!sample || sample.tick < openingTick || sample.tick > context.currentTick) continue
    const step = getDirectionStep(sample.direction, sample.facing)
    if (step === DIRECTION_STEP.NEUTRAL) continue
    if (step === previousStep) continue
    const previousEntry = ringEntries.at(-1)
    const restartTick = ringEntries.length > 1 ? previousEntry?.onsetTick : (stepGapOriginTick ?? sample.tick) + 1
    if (pattern.maxFrames !== undefined && openingEndTick !== undefined && sample.tick - openingEndTick > pattern.maxFrames) {
      nextOpeningTick = ringEntries[1]?.onsetTick ?? restartTick
      break
    }
    if (pattern.maxFrames === undefined && stepGapOriginTick !== undefined && sample.tick - stepGapOriginTick > context.config.directionStepGapFrames) {
      nextOpeningTick = restartTick
      break
    }
    const ringIndex = getRelativeStepIndex(step)
    if (ringIndex === undefined) continue
    if (previousRingIndex !== undefined) {
      const signedDelta = getSignedRingDelta(previousRingIndex, ringIndex)
      if (signedDelta === HALF_RING) {
        nextOpeningTick = sample.tick
        break
      }
      if (signedDelta === 0) continue
      if (directionSign === NO_DIRECTION_SIGN) {
        directionSign = signedDelta > 0 ? CLOCKWISE : COUNTER_CLOCKWISE
      } else if ((signedDelta > 0 && directionSign === COUNTER_CLOCKWISE) || (signedDelta < 0 && directionSign === CLOCKWISE)) {
        nextOpeningTick = restartTick
        break
      }
      totalProgress += Math.abs(signedDelta)
    }
    const runEndIndex = getContiguousRunEndIndex(window.samples, index, (entry) => (
      getDirectionStep(entry.direction, entry.facing) === step
    ))
    const runEndTick = window.samples[runEndIndex]?.tick ?? sample.tick
    if (pattern.maxFrames === undefined && stepGapOriginTick !== undefined) {
      stepLimits.push(toLimit({
        check: SEQUENCE_CHECK.DIRECTION_STEP_GAP,
        tick: sample.tick,
        actual: sample.tick - stepGapOriginTick,
        allowed: context.config.directionStepGapFrames,
        inputs: { direction: previousStep, nextDirection: step },
      }, INPUT_EDGE_FRAMES))
    }
    ringEntries.push({
      step,
      onsetTick: sample.tick,
      durationFrames: runEndTick - sample.tick + 1,
    })
    openingEndTick ??= runEndTick
    stepGapOriginTick = ringEntries.length === 1 ? runEndTick : sample.tick
    previousStep = step
    previousRingIndex = ringIndex
    firstRingIndex ??= ringIndex
    const cardinals = countCardinals(firstRingIndex * directionSign, totalProgress)
    if (ringEntries.length >= pattern.minDirections && cardinals >= pattern.rotations * CARDINALS_PER_ROTATION) {
      limits ??= pattern.maxFrames === undefined
        ? [...stepLimits]
        : toTurnLimits(pattern.maxFrames, { minDirections: countShortestDirections(pattern), frames: sample.tick - openingEndTick, endTick: sample.tick })
      // Keep later steps so the button can match the closest one.
      matches.unshift({
        matched: toMatchedEntries(context.stageIndex, ringEntries),
        startTick: ringEntries[0]?.onsetTick ?? openingTick,
        endTick: sample.tick,
        limits,
        readerData: {
          patternKind: DIRECTION_PATTERN_KIND.ROTATION,
          rotationDirection: directionSign,
          progress: totalProgress,
        },
      })
    }
  }

  if (matches.length > 0) return { result: { matches }, nextOpeningTick }
  const matched = toMatchedEntries(context.stageIndex, ringEntries)
  return {
    result: {
      matches: [],
      partial: matched.length === 0 ? undefined : {
        matched,
        startTick: ringEntries[0]?.onsetTick,
        readerData: { patternKind: DIRECTION_PATTERN_KIND.ROTATION, rotationDirection: directionSign, progress: totalProgress },
      },
    },
    nextOpeningTick,
  }
}

function getRingEntries({ samples }: SampleWindow, { fromTick, currentTick }: MatchContext): RotationRingEntry[] {
  const entries: RotationRingEntry[] = []
  let previousStep: DirectionStep | undefined
  for (const { direction, facing, tick } of samples) {
    if (tick < fromTick || tick > currentTick) continue
    const step = getDirectionStep(direction, facing)
    const last = entries.at(-1)
    if (step === previousStep && last) last.durationFrames += step === DIRECTION_STEP.NEUTRAL ? 0 : 1
    else if (step !== DIRECTION_STEP.NEUTRAL) entries.push({ step, onsetTick: tick, durationFrames: 1 })
    previousStep = step
  }
  return entries
}

function findTurnStarts(entries: readonly RotationRingEntry[], set: DirectionSet, directionCount: number): (number | undefined)[] {
  const latest: number[] = []
  return entries.map(({ step }, index) => {
    const group = set.findIndex((steps) => steps.includes(step))
    if (group < 0) return undefined
    latest[group] = index
    return latest.filter((start) => start !== undefined).sort((first, second) => second - first)[directionCount - 1]
  })
}

function findRotationStarts(entries: readonly RotationRingEntry[], sets: readonly DirectionSet[], rotations: number, lastTurnDirections?: number): (number | undefined)[] {
  const fullTurns = sets.map((set) => findTurnStarts(entries, set, set.length))
  let starts: (number | undefined)[] = []
  for (let turn = 0; turn < rotations; turn += 1) {
    const previous = starts
    const latestEnds: (number | undefined)[] = []
    for (const [index, start] of previous.entries()) {
      latestEnds.push(start === undefined ? latestEnds.at(-1) : index)
    }
    const turns = turn === rotations - 1 && lastTurnDirections !== undefined
      ? sets.map((set) => findTurnStarts(entries, set, lastTurnDirections))
      : fullTurns
    starts = entries.map((_, end) => {
      let best: number | undefined
      for (const [index, set] of sets.entries()) {
        const turnStart = turns[index]?.[end]
        if (turnStart === undefined) continue
        let previousEnd = latestEnds[turnStart - 1]
        while (previousEnd !== undefined && countsAsSameDirection(entries[previousEnd], entries[turnStart], set)) {
          previousEnd = latestEnds[previousEnd - 1]
        }
        const previousStart = previous[previousEnd ?? -1]
        const start = turn === 0 ? turnStart : previousStart
        if (start !== undefined && (best === undefined || start > best)) best = start
      }
      return best
    })
  }
  return starts
}

function getFramesAfter({ onsetTick, durationFrames }: RotationRingEntry, endTick: number): number {
  return endTick - (onsetTick + durationFrames - 1)
}

function matchDirectionSets(sets: readonly DirectionSet[], pattern: RotationPattern, window: SampleWindow, context: MatchContext): StageMatchResult {
  const { rotations, lastTurnDirections, maxFrames = Number.POSITIVE_INFINITY } = pattern
  const entries = getRingEntries(window, context)
  const readerData = { patternKind: DIRECTION_PATTERN_KIND.ROTATION }
  const turnRoute: TurnRoute = { ...pattern, directionSets: [...sets] }
  const matches: StageMatch[] = []
  const misses: StageMiss[] = []
  const starts = findRotationStarts(entries, sets, rotations, lastTurnDirections)
  for (const [endIndex, last] of entries.entries()) {
    const startIndex = starts[endIndex]
    const first = startIndex === undefined ? undefined : entries[startIndex]
    if (!first) continue
    const matched = toMatchedEntries(context.stageIndex, entries.slice(startIndex, endIndex + 1))
    const frames = getFramesAfter(first, last.onsetTick)
    if (frames <= maxFrames) {
      const limits = toTurnLimits(pattern.maxFrames, { minDirections: countShortestDirections(pattern), frames, endTick: last.onsetTick })
      matches.push({ matched, startTick: first.onsetTick, endTick: last.onsetTick, limits, readerData, turnRoute })
    } else misses.push({ check: SEQUENCE_CHECK.TURN_DURATION, tick: last.onsetTick, actual: frames, allowed: maxFrames, matched, readerData, turnRoute })
  }
  const lastMatchTick = matches.at(-1)?.endTick ?? -Infinity
  const getEntriesBefore = (tick: number) => entries.filter((entry) => entry.onsetTick > lastMatchTick && getFramesAfter(entry, tick) <= maxFrames)
  const live = getEntriesBefore(context.currentTick)
  const recent = live.length > 0 ? live : getEntriesBefore(entries.at(-1)?.onsetTick ?? context.currentTick)
  const hasNewProgress = recent.length > (matches.length > 0 ? 1 : 0)
  const partial = hasNewProgress ? { matched: toMatchedEntries(context.stageIndex, recent), startTick: live[0]?.onsetTick, readerData } : undefined
  return { matches, partial, misses: misses.filter(({ tick }) => tick > lastMatchTick) }
}

function matchRotationPattern(
  pattern: RotationPattern,
  window: SampleWindow,
  context: MatchContext,
): StageMatchResult {
  if (pattern.directionSets) return matchDirectionSets(pattern.directionSets, pattern, window, context)
  let attempt = matchRotationFrom(pattern, window, context, context.fromTick)
  const matches = [...attempt.result.matches]
  while (attempt.nextOpeningTick !== undefined) {
    attempt = matchRotationFrom(pattern, window, context, attempt.nextOpeningTick)
    matches.push(...attempt.result.matches)
  }
  return matches.length > 0 ? { matches } : attempt.result
}

function readExampleSteps(value: unknown, commandId: string): DirectionStep[] | undefined {
  if (value === undefined) return undefined
  if (!Array.isArray(value) || !value.every(isDirectionStep)) throw new Error(`Command “${commandId}” has invalid rotation exampleSteps.`)
  return value
}

export const rotationPatternMatcher: DirectionPatternMatcher<RotationPattern> = {
  kind: DIRECTION_PATTERN_KIND.ROTATION,
  validate(pattern, commandId) {
    return {
      kind: DIRECTION_PATTERN_KIND.ROTATION,
      minDirections: readFrames(pattern, 'minDirections', MIN_ROTATION_DIRECTIONS, commandId, 'rotation minDirections'),
      maxFrames: readOptionalFrames(pattern, 'maxFrames', INPUT_EDGE_FRAMES, commandId, 'rotation maxFrames'),
      ...readTurn(pattern, commandId),
      exampleSteps: readExampleSteps(pattern.exampleSteps, commandId),
    }
  },
  match: matchRotationPattern,
  describe(pattern) {
    return {
      pattern: pattern.kind,
      properties: { minDirections: pattern.minDirections, rotations: pattern.rotations },
      exampleSteps: pattern.exampleSteps,
    }
  },
  requiredHistoryFrames() {
    return 0
  },
  idealFrames: countShortestDirections,
}
