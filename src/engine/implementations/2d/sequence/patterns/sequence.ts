import { getMatchedInputName, isRecord, MATCHED_INPUT_KIND, type InputHistorySample, type MatchedInput } from '@/engine'
import { SEQUENCE_CHECK } from '../checks'
import { DEFAULT_PRIORITY, DIRECTION_PATTERN_KIND, INPUT_EDGE_FRAMES, MIN_HOLD_FRAMES, REPEAT_INPUT_RELEASE_FRAMES, type DirectionPatternMap, type DirectionRegion, type DirectionStepMatch, type OrderedTurnRoute } from '../command'
import { makeHoldEntry, makeHoldRule, type HoldRule } from '../hold-rules'
import { toLimit, toTurnLimits } from '../limits'
import { MIN_TRY_DIRECTIONS } from '../matched-inputs'
import { mergePartials } from '../partials'
import { readOrderedTurn } from '../route-marks'
import type {
  DirectionPatternMatcher,
  MatchContext,
  SampleWindow,
  StageLimit,
  StageMatch,
  StageMatchResult,
  StageMiss,
  StagePartial,
} from '../types'
import { DIRECTION_STEP, type DirectionStep, type SignFacing } from '../../directions'
import {
  findDirectionHoldStartTick,
  findPreviousSample, findSampleIndex,
  getContiguousRunEndIndex,
  getContiguousRunStartIndex,
  getDirectionStep,
  isStepInRegion,
  matchesStepAcceptance,
  RELATIVE_STEP_RING,
} from '../samples'
import {
  assertBoundsOrder,
  isDirectionRegion,
  isDirectionStep,
  readBoolean,
  readOptionalFrames,
} from '../validation'

type SequencePattern = DirectionPatternMap[typeof DIRECTION_PATTERN_KIND.SEQUENCE]
const BINARY_SPLIT = 2
const MATCHED_STEPS_IN_SKIP = 0
const UNSET_EXPIRY_TICK = 0

type SequenceRun = {
  steps: readonly DirectionStepMatch[]
  direct: boolean
  window: SampleWindow
  context: MatchContext
  maxFrames?: number
  turnRoute?: OrderedTurnRoute
  indices: Map<DirectionStepMatch, { held: number[]; fresh: number[] }>
}

type Walk = {
  stepIndex: number
  cursorTick: number
  matched: MatchedInput[]
  holdRules: HoldRule[]
  limits: StageLimit[]
  startTick?: number
  lastMatchedTick?: number
  stepGapOriginTick?: number
  openingEndTick?: number
  heldAtStepStart: boolean
  previous?: Walk
}

type Attempt = {
  openingTick: number
  matches: StageMatch[]
  partials: StagePartial[]
  misses: StageMiss[]
  overshoots: StageMiss[]
  deadTick: number
}

function sampleMatchesStep(sample: InputHistorySample<SignFacing>, step: DirectionStepMatch): boolean {
  return matchesStepAcceptance(sample.direction, sample.facing, step.accepts)
}

function hasHoldFrames(step: DirectionStepMatch): boolean {
  return step.minHoldFrames !== undefined || step.maxHoldFrames !== undefined
}

function getMatchedDirectionStep(sample: InputHistorySample<SignFacing>, step: DirectionStepMatch): DirectionStep {
  if (typeof step.accepts === 'string') return getDirectionStep(sample.direction, sample.facing)
  const actual = getDirectionStep(sample.direction, sample.facing)
  return step.accepts.includes(actual) ? actual : step.accepts[0] ?? DIRECTION_STEP.NEUTRAL
}

function getExpectedDirection(step: DirectionStepMatch): string | undefined {
  return typeof step.accepts === 'string' ? step.accepts : step.accepts[0]
}

function wasHeldBefore(window: SampleWindow, tick: number, step: DirectionStepMatch): boolean {
  const previous = findPreviousSample(window.allSamples, tick)
  return previous !== undefined && sampleMatchesStep(previous, step)
}

function isNewDirection(window: SampleWindow, sample: InputHistorySample<SignFacing>): boolean {
  const previous = findPreviousSample(window.allSamples, sample.tick)
  return previous === undefined || getDirectionStep(previous.direction, previous.facing) !== getDirectionStep(sample.direction, sample.facing)
}

// A single hold cannot satisfy two steps that share a direction.
function needsNewDirection({ lastMatchedTick, heldAtStepStart }: Walk): boolean {
  return lastMatchedTick !== undefined && !heldAtStepStart
}

function findStepIndex({ window, indices }: SequenceRun, fromTick: number, step: DirectionStepMatch, needsNew = false): number {
  const { samples } = window
  if (fromTick > window.toTick) return -1
  let matches = indices.get(step)
  if (!matches) {
    matches = { held: [], fresh: [] }
    for (const [index, sample] of samples.entries()) {
      if (!sampleMatchesStep(sample, step) || (step.fresh && wasHeldBefore(window, sample.tick, step))) continue
      matches.held.push(index)
      if (isNewDirection(window, sample)) matches.fresh.push(index)
    }
    indices.set(step, matches)
  }
  const candidates = needsNew ? matches.fresh : matches.held
  let low = 0
  let high = candidates.length
  while (low < high) {
    const middle = Math.floor((low + high) / BINARY_SPLIT)
    const sample = samples[candidates[middle] ?? -1]
    if (sample && sample.tick < fromTick) low = middle + 1
    else high = middle
  }
  return candidates[low] ?? -1
}

function getRunEndTick(window: SampleWindow, index: number, step: DirectionStepMatch): number {
  const endIndex = getContiguousRunEndIndex(window.samples, index, (sample) => sampleMatchesStep(sample, step))
  return window.samples[endIndex]?.tick ?? window.toTick
}

function getStepGapFrames({ steps, context }: SequenceRun, { stepIndex }: Walk): number {
  return steps[stepIndex]?.maxGapFrames ?? context.config.directionStepGapFrames
}

function getStaleTick(run: SequenceRun, walk: Walk): number {
  if (walk.stepGapOriginTick === undefined) return Number.POSITIVE_INFINITY
  return walk.stepGapOriginTick + getStepGapFrames(run, walk) + 1
}

function pushPartial(run: SequenceRun, walk: Walk, attempt: Attempt, hold?: { entry: MatchedInput; startTick: number }) {
  const startTick = walk.startTick ?? hold?.startTick
  const matched = hold ? [...walk.matched, hold.entry] : walk.matched
  attempt.partials.push({ matched, startTick })
  attempt.deadTick = Math.max(attempt.deadTick, hold ? Number.POSITIVE_INFINITY : getStaleTick(run, walk))
}

function pushMatch(run: SequenceRun, walk: Walk, attempt: Attempt, startTick: number, endTick: number, extra: Partial<StageMatch>) {
  const frames = endTick - (walk.openingEndTick ?? startTick)
  if (run.maxFrames !== undefined && frames > run.maxFrames) {
    attempt.misses.push({ check: SEQUENCE_CHECK.TURN_DURATION, tick: endTick, actual: frames, allowed: run.maxFrames, matched: walk.matched, turnRoute: run.turnRoute })
    attempt.deadTick = Math.max(attempt.deadTick, endTick)
    return
  }
  const turnLimits = toTurnLimits(run.maxFrames, { minDirections: run.steps.length, frames, endTick })
  attempt.deadTick = Number.POSITIVE_INFINITY
  attempt.matches.push({
    matched: walk.matched,
    startTick,
    endTick,
    holdRules: walk.holdRules,
    limits: [...walk.limits, ...turnLimits],
    turnRoute: run.turnRoute,
    readerData: { patternKind: DIRECTION_PATTERN_KIND.SEQUENCE },
    ...extra,
  })
}

// Later entries into the step extend the next step’s window.
function findReentries({ window, context, steps, direct }: SequenceRun, step: DirectionStepMatch, walk: Walk, firstIndex: number, staleTick: number): number[] {
  if (walk.stepIndex === 0 || direct) return []
  const isTimedByButton = walk.stepIndex === steps.length - 1 && context.command.stages[context.stageIndex]?.buttons !== undefined
  if (!isTimedByButton && step.accepts.length === 1) return []
  const reentries: number[] = []
  for (let index = firstIndex + 1; index < window.samples.length; index += 1) {
    const sample = window.samples[index]
    if (!sample || sample.tick >= staleTick) break
    const direction = getDirectionStep(sample.direction, sample.facing)
    if (step.avoids?.includes(direction) && isNewDirection(window, sample)) break
    if (sampleMatchesStep(sample, step) && isNewDirection(window, sample)) reentries.push(index)
  }
  return reentries
}

function findInterruption({ window, direct }: SequenceRun, { avoids = [] }: DirectionStepMatch, { cursorTick, lastMatchedTick }: Walk, stepTick: number): number | undefined {
  if (!direct && avoids.length === 0) return undefined
  const isUnwanted = (sample: InputHistorySample<SignFacing>) => {
    const step = getDirectionStep(sample.direction, sample.facing)
    return avoids.includes(step) || (direct && step !== DIRECTION_STEP.NEUTRAL)
  }
  if (lastMatchedTick === undefined) {
    const previous = findPreviousSample(window.allSamples, stepTick)
    return previous && avoids.length > 0 && isUnwanted(previous) ? stepTick : undefined
  }
  if (cursorTick > window.toTick) return undefined
  for (let index = Math.max(0, findSampleIndex(window.samples, cursorTick)); index < window.samples.length; index += 1) {
    const sample = window.samples[index]
    if (!sample || sample.tick >= stepTick) break
    if (sample.tick >= cursorTick && isUnwanted(sample) && isNewDirection(window, sample)) return sample.tick
  }
  return undefined
}

function makeDirectionEntry(
  run: SequenceRun,
  step: DirectionStepMatch,
  sample: InputHistorySample<SignFacing>,
  index: number,
  lastMatchedTick: number | undefined,
): { entry: MatchedInput; runEndTick: number } {
  const runEndTick = getRunEndTick(run.window, index, step)
  return {
    runEndTick,
    entry: {
      kind: MATCHED_INPUT_KIND.DIRECTION,
      stage: run.context.stageIndex,
      step: getMatchedDirectionStep(sample, step),
      tick: sample.tick,
      durationFrames: runEndTick - sample.tick + 1,
      gapFromPrevious: lastMatchedTick === undefined ? undefined : sample.tick - lastMatchedTick,
      fresh: step.fresh || undefined,
    },
  }
}

type LaterEntry = { index: number; stepIndex: number; step: DirectionStepMatch; sample: InputHistorySample<SignFacing>; skippedSteps: number }

function findSkippedStepEntry(
  run: SequenceRun,
  walk: Walk,
  stepIndex: number,
  fromTick: number,
  beforeTick: number,
): LaterEntry | undefined {
  const { window, steps } = run
  let earliest: LaterEntry | undefined
  for (let laterIndex = stepIndex + 1; laterIndex < steps.length; laterIndex += 1) {
    const laterStep = steps[laterIndex]
    if (!laterStep || hasHoldFrames(laterStep)) continue
    const laterSampleIndex = findStepIndex(run, fromTick, laterStep, true)
    const laterSample = window.samples[laterSampleIndex]
    if (!laterSample || laterSample.tick >= beforeTick) continue
    if (!earliest || laterSample.tick < earliest.sample.tick) {
      earliest = { index: laterSampleIndex, stepIndex: laterIndex, step: laterStep, sample: laterSample, skippedSteps: laterIndex - stepIndex }
    }
  }
  const step = steps[stepIndex]
  if (!earliest || !step) return undefined
  if (findInterruption(run, step, walk, earliest.sample.tick) !== undefined) return undefined
  return earliest
}

function findFollowingEntries(run: SequenceRun, walk: Walk, { stepIndex: skippedToIndex, sample: { tick } }: LaterEntry): MatchedInput[] {
  const { window, steps } = run
  const following: MatchedInput[] = []
  let lastTick = tick
  for (let stepIndex = skippedToIndex + 1; stepIndex < steps.length; stepIndex += 1) {
    const step = steps[stepIndex]
    if (!step || hasHoldFrames(step)) break
    const currentWalk = { ...walk, stepIndex, cursorTick: lastTick + 1, lastMatchedTick: lastTick, stepGapOriginTick: lastTick }
    const index = findStepIndex(run, currentWalk.cursorTick, step, true)
    const sample = window.samples[index]
    if (!sample || sample.tick >= getStaleTick(run, currentWalk)) break
    if (findSkippedStepEntry(run, currentWalk, stepIndex, currentWalk.cursorTick, sample.tick) || findInterruption(run, step, currentWalk, sample.tick) !== undefined) break
    following.push(makeDirectionEntry(run, step, sample, index, lastTick).entry)
    lastTick = sample.tick
  }
  return following
}

function makeSkipMiss(run: SequenceRun, walk: Walk, skipped: LaterEntry, slowStepIndex?: number): StageMiss | undefined {
  const step = run.steps[walk.stepIndex]
  const direction = step && getExpectedDirection(step)
  if (direction === undefined) return undefined
  const { sample, skippedSteps } = skipped
  return {
    check: SEQUENCE_CHECK.MISSING_DIRECTION,
    actual: MATCHED_STEPS_IN_SKIP,
    allowed: skippedSteps,
    inputs: { direction },
    tick: sample.tick,
    matched: [...walk.matched, makeDirectionEntry(run, skipped.step, sample, skipped.index, walk.lastMatchedTick).entry],
    matchedAfterSkip: findFollowingEntries(run, walk, skipped),
    stepsInTime: slowStepIndex ?? (sample.tick >= getStaleTick(run, walk) ? walk.matched.length : undefined),
  }
}

function findMissingStep(run: SequenceRun, walk: Walk): StageMiss | undefined {
  const { window, steps } = run
  let current = walk
  for (let stepIndex = walk.stepIndex; stepIndex < steps.length; stepIndex += 1) {
    const step = steps[stepIndex]
    if (!step || hasHoldFrames(step)) return undefined
    const index = findStepIndex(run, current.cursorTick, step, needsNewDirection(current))
    const sample = window.samples[index]
    const skipped = findSkippedStepEntry(run, current, stepIndex, current.cursorTick, sample?.tick ?? Number.POSITIVE_INFINITY)
    if (skipped) {
      // Prefer the timing miss unless the skip reaches the final step.
      const isAfterSlowStep = stepIndex > walk.stepIndex
      if (isAfterSlowStep && skipped.stepIndex < steps.length - 1) return undefined
      return makeSkipMiss(run, current, skipped, isAfterSlowStep ? walk.stepIndex : undefined)
    }
    if (!sample || findInterruption(run, step, current, sample.tick) !== undefined) return undefined
    const { entry } = makeDirectionEntry(run, step, sample, index, current.lastMatchedTick)
    current = {
      ...current,
      stepIndex: stepIndex + 1,
      cursorTick: sample.tick + 1,
      matched: [...current.matched, entry],
      lastMatchedTick: sample.tick,
      stepGapOriginTick: sample.tick,
      heldAtStepStart: false,
    }
  }
  return undefined
}

// A step entered out of order may never be re-entered.
function findOvershoot(run: SequenceRun, { previous, lastMatchedTick }: Walk): StageMiss | undefined {
  if (!previous || previous.lastMatchedTick === undefined || lastMatchedTick === undefined) return undefined
  const step = run.steps[previous.stepIndex]
  const firstEntry = step && run.window.samples[findStepIndex(run, previous.cursorTick, step, needsNewDirection(previous))]
  const skipped = findSkippedStepEntry(run, previous, previous.stepIndex, previous.cursorTick, firstEntry?.tick ?? lastMatchedTick)
  return skipped && makeSkipMiss(run, previous, skipped)
}

function walkPlainStep(run: SequenceRun, step: DirectionStepMatch, walk: Walk, attempt: Attempt) {
  const { window } = run
  const index = findStepIndex(run, walk.cursorTick, step, needsNewDirection(walk))
  const sample = window.samples[index]
  const interruptedTick = findInterruption(run, step, walk, sample?.tick ?? Number.POSITIVE_INFINITY)
  const staleTick = getStaleTick(run, walk)
  const missing = !sample || interruptedTick !== undefined || sample.tick >= staleTick ? findMissingStep(run, walk) : undefined
  if (missing) {
    const failedTick = Math.min(missing.tick, sample?.tick ?? missing.tick)
    attempt.misses.push({ ...missing, tick: failedTick })
    attempt.deadTick = Math.max(attempt.deadTick, failedTick)
    return
  }
  if (interruptedTick !== undefined) {
    attempt.partials.push({ matched: walk.matched, startTick: walk.startTick })
    attempt.deadTick = Math.max(attempt.deadTick, interruptedTick)
    return
  }
  if (!sample) {
    pushPartial(run, walk, attempt)
    const miss = findOvershoot(run, walk)
    if (miss) attempt.overshoots.push(miss)
    return
  }
  if (sample.tick >= staleTick) {
    const previousEntry = walk.matched.at(-1)
    attempt.misses.push({
      check: SEQUENCE_CHECK.DIRECTION_STEP_GAP,
      actual: sample.tick - (walk.stepGapOriginTick ?? sample.tick),
      allowed: getStepGapFrames(run, walk),
      inputs: {
        direction: previousEntry && getMatchedInputName(previousEntry),
        nextDirection: getMatchedDirectionStep(sample, step),
      },
      tick: sample.tick,
      matched: walk.matched,
    })
    attempt.deadTick = Math.max(attempt.deadTick, staleTick)
    return
  }
  for (const entryIndex of [index, ...findReentries(run, step, walk, index, staleTick)]) enterStep(run, step, walk, attempt, entryIndex)
}

function measureStepGap(run: SequenceRun, step: DirectionStepMatch, walk: Walk, sample: InputHistorySample<SignFacing>): StageLimit[] {
  if (walk.stepGapOriginTick === undefined) return []
  const previousEntry = walk.matched.at(-1)
  return [toLimit({
    check: SEQUENCE_CHECK.DIRECTION_STEP_GAP,
    tick: sample.tick,
    actual: sample.tick - walk.stepGapOriginTick,
    allowed: getStepGapFrames(run, walk),
    inputs: {
      direction: previousEntry && getMatchedInputName(previousEntry),
      nextDirection: getMatchedDirectionStep(sample, step),
    },
  }, MIN_HOLD_FRAMES + (step.fresh ? REPEAT_INPUT_RELEASE_FRAMES : 0))]
}

function enterStep(run: SequenceRun, step: DirectionStepMatch, walk: Walk, attempt: Attempt, index: number) {
  const sample = run.window.samples[index]
  if (!sample) return
  const isOpening = walk.lastMatchedTick === undefined
  const { entry, runEndTick } = makeDirectionEntry(run, step, sample, index, walk.lastMatchedTick)
  walkSteps(run, {
    ...walk,
    stepIndex: walk.stepIndex + 1,
    cursorTick: sample.tick + 1,
    matched: [...walk.matched, entry],
    limits: [...walk.limits, ...measureStepGap(run, step, walk, sample)],
    startTick: walk.startTick ?? sample.tick,
    lastMatchedTick: sample.tick,
    // Walking or crouching can supply the opening direction.
    stepGapOriginTick: isOpening || walk.heldAtStepStart ? runEndTick : sample.tick,
    openingEndTick: walk.openingEndTick ?? runEndTick,
    heldAtStepStart: false,
    previous: walk,
  }, attempt)
}

// A charge can end within its accepted region.
function findNextStepOnsets(
  window: SampleWindow,
  nextStep: DirectionStepMatch,
  firstTick: number,
  lastTick: number,
): { tick: number; heldAtStepStart: boolean }[] {
  const onsets: { tick: number; heldAtStepStart: boolean }[] = []
  for (const sample of window.samples) {
    if (sample.tick < firstTick || sample.tick > lastTick || !sampleMatchesStep(sample, nextStep)) continue
    const heldAtStepStart = wasHeldBefore(window, sample.tick, nextStep)
    if (heldAtStepStart && (sample.tick > firstTick || nextStep.fresh === true)) continue
    onsets.push({ tick: sample.tick, heldAtStepStart })
  }
  return onsets
}

function walkHoldStep(run: SequenceRun, step: DirectionStepMatch, walk: Walk, attempt: Attempt) {
  const { window, context, steps } = run
  const nextStep = steps[walk.stepIndex + 1]
  const sample = window.samples[findStepIndex(run, walk.cursorTick, step)]
  if (!sample) {
    pushPartial(run, walk, attempt)
    return
  }
  const matchesStep = (entry: InputHistorySample<SignFacing>) => sampleMatchesStep(entry, step)
  const sampleIndex = window.allSamples.indexOf(sample)
  const runStartIndex = getContiguousRunStartIndex(window.allSamples, sampleIndex, matchesStep)
  const runEndTick = window.allSamples[getContiguousRunEndIndex(window.allSamples, sampleIndex, matchesStep)]?.tick ?? sample.tick
  const holdStartTick = findDirectionHoldStartTick(context, window.allSamples, step.accepts, runStartIndex, runEndTick)
  const inputName: DirectionRegion | DirectionStep = typeof step.accepts === 'string' ? step.accepts : getMatchedDirectionStep(sample, step)
  const reachedTick = holdStartTick + (step.minHoldFrames ?? MIN_HOLD_FRAMES) - 1
  const active = runEndTick === context.currentTick
  const startTick = Math.max(holdStartTick, context.fromTick)
  const holdUntil = (endTick: number | undefined) => makeHoldEntry(
    context.stageIndex,
    MATCHED_INPUT_KIND.DIRECTION,
    inputName,
    holdStartTick,
    endTick,
    (endTick ?? context.currentTick) - holdStartTick + 1,
  )
  const endHold = (endTick: number, heldAtStepStart: boolean): Walk => {
    const hold = holdUntil(endTick)
    return {
      ...walk,
      stepIndex: walk.stepIndex + 1,
      cursorTick: endTick + 1,
      matched: [...walk.matched, hold],
      holdRules: [...walk.holdRules, makeHoldRule(hold, step.minHoldFrames, step.maxHoldFrames)],
      startTick: walk.startTick ?? startTick,
      lastMatchedTick: endTick,
      stepGapOriginTick: endTick,
      heldAtStepStart,
    }
  }

  if (nextStep) {
    for (const onset of findNextStepOnsets(window, nextStep, Math.max(reachedTick + 1, sample.tick), runEndTick)) {
      walkSteps(run, endHold(onset.tick - 1, onset.heldAtStepStart), attempt)
    }
  }
  if (active && (nextStep || runEndTick < reachedTick)) {
    pushPartial(run, walk, attempt, { entry: holdUntil(undefined), startTick })
    return
  }
  if (nextStep) {
    walkSteps(run, endHold(runEndTick, false), attempt)
    return
  }
  const completed = runEndTick >= reachedTick
  const endTick = completed ? Math.max(reachedTick, context.fromTick) : runEndTick
  pushMatch(run, endHold(endTick, false), attempt, walk.startTick ?? startTick, completed ? endTick : runEndTick + 1, { heldUntilTick: runEndTick })
}

function walkSteps(run: SequenceRun, walk: Walk, attempt: Attempt) {
  const step = run.steps[walk.stepIndex]
  if (step) {
    if (hasHoldFrames(step)) walkHoldStep(run, step, walk, attempt)
    else walkPlainStep(run, step, walk, attempt)
    return
  }
  const endTick = walk.lastMatchedTick ?? run.context.fromTick
  const [entry] = walk.matched
  const heldAtPress = run.steps.length === 1 && entry?.kind === MATCHED_INPUT_KIND.DIRECTION
    ? { heldUntilTick: entry.tick + entry.durationFrames - 1, startsAtButton: true }
    : {}
  pushMatch(run, walk, attempt, walk.startTick ?? endTick, endTick, heldAtPress)
}

function findOpeningTicks(opening: DirectionStepMatch, window: SampleWindow): number[] {
  return window.samples
    .filter((sample) => (
      sample.tick >= window.fromTick
      && sampleMatchesStep(sample, opening)
      && (sample.tick === window.fromTick || !wasHeldBefore(window, sample.tick, opening))
    ))
    .map((sample) => sample.tick)
}

function countReachedSteps({ partials, misses }: Attempt): number {
  return Math.max(0, ...[...partials, ...misses].map(({ matched = [] }) => matched.length))
}

type AttemptMiss = { attempt: Attempt; miss: StageMiss; isOvershoot: boolean }

function getAttemptMisses(attempt: Attempt): AttemptMiss[] {
  return [
    ...attempt.misses.map((miss) => ({ attempt, miss, isOvershoot: false })),
    ...attempt.overshoots.map((miss) => ({ attempt, miss, isOvershoot: true })),
  ]
}

function findLatestMisses(attempts: readonly Attempt[]): StageMiss[] {
  // Show newer progress while the finished motion waits for its button.
  const unfinished = attempts.filter(({ matches }) => matches.length === 0)
  const candidates = unfinished.flatMap((attempt) => getAttemptMisses(attempt)).sort((first, second) => first.miss.tick - second.miss.tick)
  const isHidden = ({ attempt, miss, isOvershoot }: AttemptMiss) => unfinished.some((other) => (
    other.openingTick < miss.tick
      && other.deadTick > miss.tick
      && !(isOvershoot && other === attempt)
      && countReachedSteps(other) >= (miss.matched?.length ?? 0)
  ))
  // A late step can look like a new opening.
  const continuesOlderTry = ({ attempt, miss }: AttemptMiss) => miss.check === SEQUENCE_CHECK.MISSING_DIRECTION && candidates.some(({ miss: older }) => (
    older.check === SEQUENCE_CHECK.DIRECTION_STEP_GAP
      && older.tick === attempt.openingTick
      && (older.matched?.length ?? 0) >= (miss.matched?.length ?? 0)
  ))
  const misses = candidates.filter((candidate) => !isHidden(candidate) && !continuesOlderTry(candidate)).map(({ miss }) => miss)
  return misses.filter(({ tick }) => tick === misses.at(-1)?.tick)
}

function matchSequencePattern(
  pattern: SequencePattern,
  window: SampleWindow,
  context: MatchContext,
): StageMatchResult {
  const [opening] = pattern.steps
  if (!opening) return { matches: [] }
  const turnRoute = pattern.turn && {
    ...pattern.turn,
    steps: pattern.steps.map(({ accepts }) => typeof accepts === 'string'
      ? RELATIVE_STEP_RING.filter((step) => isStepInRegion(step, accepts))
      : accepts),
  }
  const run: SequenceRun = { steps: pattern.steps, direct: pattern.direct === true, maxFrames: pattern.maxFrames, turnRoute, window, context, indices: new Map() }
  const attempts = findOpeningTicks(opening, window).map((openingTick) => {
    const attempt: Attempt = { openingTick, matches: [], partials: [], misses: [], overshoots: [], deadTick: UNSET_EXPIRY_TICK }
    walkSteps(run, { stepIndex: 0, cursorTick: openingTick, matched: [], holdRules: [], limits: [], heldAtStepStart: false }, attempt)
    return attempt
  })
  const matches = attempts.flatMap((attempt) => attempt.matches).map((match) => ({ ...match, priority: pattern.priority }))
  const latestMisses = findLatestMisses(attempts)
  const misses = latestMisses.length > 0 ? latestMisses : undefined
  if (matches.length > 0) {
    const newer = attempts.filter(({ openingTick }) => matches.every(({ endTick }) => endTick < openingTick)).flatMap(({ partials }) => partials)
    return { matches, misses, partial: mergePartials(newer.filter(({ matched }) => matched.length >= MIN_TRY_DIRECTIONS)) }
  }
  const live = attempts.filter((attempt) => attempt.deadTick > context.currentTick).flatMap((attempt) => attempt.partials)
  const lastMiss = misses?.at(-1)
  const opensAtSkip = lastMiss?.check === SEQUENCE_CHECK.MISSING_DIRECTION
  if (lastMiss && live.every(({ matched }) => matched.length < MIN_TRY_DIRECTIONS)) {
    const newer = attempts.filter(({ openingTick }) => openingTick > lastMiss.tick || (opensAtSkip && openingTick === lastMiss.tick)).flatMap(({ partials }) => partials).filter(({ matched }) => matched.length >= MIN_TRY_DIRECTIONS)
    if (newer.length > 0) return { matches, partial: mergePartials(newer.map(({ matched }) => ({ matched }))), misses }
  }
  const stale = attempts.flatMap((attempt) => attempt.partials).map(({ matched }) => ({ matched }))
  return { matches, partial: mergePartials(live) ?? mergePartials(stale), misses }
}

function validateAvoids(avoids: unknown, commandId: string): DirectionStep[] | undefined {
  if (avoids === undefined) return undefined
  if (!Array.isArray(avoids) || !avoids.every(isDirectionStep)) throw new Error(`Command “${commandId}” has invalid directions to avoid.`)
  return avoids
}

function validateAccepts(accepts: unknown, commandId: string): DirectionStep[] | DirectionRegion {
  if (typeof accepts === 'string') {
    if (!isDirectionRegion(accepts)) throw new Error(`Command “${commandId}” has unknown direction region “${accepts}”.`)
    return accepts
  }
  if (!Array.isArray(accepts) || accepts.length === 0) {
    throw new Error(`Command “${commandId}” has a direction step with no accepted directions.`)
  }
  return accepts.map((direction: unknown) => {
    if (!isDirectionStep(direction)) throw new Error(`Command “${commandId}” has an invalid accepted direction.`)
    return direction
  })
}

function validateStepMatch(step: unknown, commandId: string): DirectionStepMatch {
  if (!isRecord(step)) throw new Error(`Command “${commandId}” has an invalid direction step.`)
  const minHoldFrames = readOptionalFrames(step, 'minHoldFrames', MIN_HOLD_FRAMES, commandId, 'direction minHoldFrames')
  const maxHoldFrames = readOptionalFrames(step, 'maxHoldFrames', MIN_HOLD_FRAMES, commandId, 'direction maxHoldFrames')
  assertBoundsOrder(minHoldFrames, maxHoldFrames, commandId, 'direction hold')
  return {
    accepts: validateAccepts(step.accepts, commandId),
    minHoldFrames,
    maxHoldFrames,
    maxGapFrames: readOptionalFrames(step, 'maxGapFrames', MIN_HOLD_FRAMES, commandId, 'direction maxGapFrames'),
    avoids: validateAvoids(step.avoids, commandId),
    fresh: step.fresh === undefined ? undefined : readBoolean(step, 'fresh', commandId, 'direction fresh flag'),
  }
}

export const sequencePatternMatcher: DirectionPatternMatcher<SequencePattern> = {
  kind: DIRECTION_PATTERN_KIND.SEQUENCE,
  validate(pattern, commandId) {
    const steps = pattern.steps
    if (!Array.isArray(steps) || steps.length === 0) throw new Error(`Command “${commandId}” has an empty direction sequence.`)
    const validated = steps.map((step: unknown) => validateStepMatch(step, commandId))
    if (validated.at(-1)?.maxHoldFrames !== undefined) {
      throw new Error(`Command “${commandId}” has a maximum hold on its last direction, which has no end.`)
    }
    return {
      kind: DIRECTION_PATTERN_KIND.SEQUENCE,
      steps: validated,
      priority: readOptionalFrames(pattern, 'priority', DEFAULT_PRIORITY, commandId, 'direction sequence priority'),
      maxFrames: readOptionalFrames(pattern, 'maxFrames', INPUT_EDGE_FRAMES, commandId, 'direction sequence maxFrames'),
      direct: pattern.direct === undefined ? undefined : readBoolean(pattern, 'direct', commandId, 'direction sequence direct flag'),
      turn: readOrderedTurn(pattern.turn, commandId),
    }
  },
  match: matchSequencePattern,
  describe(pattern) {
    return {
      pattern: pattern.kind,
      steps: pattern.steps.map((step) => ({
        ...(typeof step.accepts === 'string' ? { region: step.accepts } : { accepts: [...step.accepts] }),
        minHoldFrames: step.minHoldFrames,
        maxHoldFrames: step.maxHoldFrames,
      })),
    }
  },
  requiredHistoryFrames(pattern) {
    return pattern.steps.reduce((total, step) => total + Math.max(step.minHoldFrames ?? 0, step.maxHoldFrames ?? 0), 0)
  },
  idealFrames(pattern) {
    return pattern.steps.reduce((total, step) => (
      total + (step.minHoldFrames ?? MIN_HOLD_FRAMES) + (step.fresh === true ? REPEAT_INPUT_RELEASE_FRAMES : 0)
    ), 0)
  },
}
