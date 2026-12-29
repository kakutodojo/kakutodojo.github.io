import { getButtonInput, getMatchedInputName, hasInputActivity, ignoreButtons, sameButtons, sameDirection, type InputHistorySample, type MatchedInput } from '@/engine'
import { SEQUENCE_CHECK } from './checks'
import type { FailedTry, MissedCheck, StageTiming, TargetAnalysis } from '@/engine/observers/input-analysis'
import { isPartOf, isPreferred, searchCommand, sortMatched, type MatchRun } from './matching'
import { BUTTON_TRIGGER_KIND, type ButtonEvent } from './command'
import { getDirections, getFirstTick, getHoldSpan, getMatchedEntryTick, MIN_TRY_DIRECTIONS } from './matched-inputs'
import { findPreviousSample, findSampleIndex, getDirectionStep } from './samples'
import { DIRECTION_STEP, type SignFacing } from '../directions'
import { getIdealGap, pickGapBounds } from './stage-metadata'
import type { CandidateMatch, CompiledCommand, SequenceEngineExtensions, StageMatch, StageMissCandidate, StagePartial } from './types'

const SINGLE_SKIPPED_STEP = 1

function isBetter(candidate: CandidateMatch, current: CandidateMatch): boolean {
  if (candidate.endTick !== current.endTick) return candidate.endTick < current.endTick
  return isPreferred(candidate, current)
}

function findStartTick(command: CompiledCommand, run: MatchRun): number | undefined {
  const events = command.stages.flatMap(({ buttons = [] }) => buttons)
  const getButtons = (used: readonly ButtonEvent[]) => used.flatMap(({ groups }) => groups.flat())
  const buttons = getButtons(events)
  const releases = getButtons(events.filter(({ trigger }) => trigger.kind === BUTTON_TRIGGER_KIND.RELEASE))
  const [first] = run.window.samples
  let heldBefore = first && first.tick === run.attemptStartTick ? first.held.filter((button) => !first.pressed.includes(button)) : []
  for (const sample of run.window.samples) {
    if (hasInputActivity(ignoreButtons(sample, heldBefore, releases), buttons)) return sample.tick
    heldBefore = heldBefore.filter((button) => sample.held.includes(button))
  }
  return undefined
}

function getExcess({ actual, allowed }: StageMissCandidate): number {
  return Math.abs(actual - allowed)
}

function getTicks({ matched = [] }: StageMissCandidate): number[] {
  return matched.map((entry) => getMatchedEntryTick(entry))
}

function getStageInputs({ matched = [], matchedAfterSkip = [] }: StageMissCandidate): MatchedInput[] {
  return [...matched, ...matchedAfterSkip]
}

function getStartTick({ matched = [] }: StageMissCandidate): number {
  return getFirstTick(matched)
}

function isMissingDirection({ check }: StageMissCandidate): boolean {
  return check === SEQUENCE_CHECK.MISSING_DIRECTION
}

// A skip can share its last input with the next try.
function startsNewTry(progressTick: number, miss: StageMissCandidate): boolean {
  const { matched = [], tick } = miss
  const lastDirectionTick = getDirections(matched).at(-1)?.startTick ?? tick
  if (isMissingDirection(miss)) return progressTick >= lastDirectionTick
  return progressTick > lastDirectionTick && progressTick !== tick
}

function isOlderTry(other: StageMissCandidate, miss: StageMissCandidate): boolean {
  const startTick = getStartTick(miss)
  const ticks = getTicks(other)
  return getStartTick(other) < startTick && !ticks.includes(startTick)
}

// Multiple skips can belong to the older try.
function isSeparateTry(miss: StageMissCandidate, other: StageMissCandidate): boolean {
  return isOlderTry(other, miss) && (getStartTick(miss) > other.tick || getExcess(miss) === SINGLE_SKIPPED_STEP)
}

function allowsSkip(progress: readonly MatchedInput[], miss: StageMissCandidate): boolean {
  const ticks = getTicks(miss)
  return progress.length >= ticks.length && progress.some((entry) => getMatchedEntryTick(entry) === ticks.at(-1))
}

function dropUnneededMisses(misses: readonly StageMissCandidate[], progress: readonly MatchedInput[]): StageMissCandidate[] {
  const others = misses.filter((miss) => !isMissingDirection(miss))
  const missing = misses.filter((miss) => (
    isMissingDirection(miss) && !allowsSkip(progress, miss) && others.every((other) => isSeparateTry(miss, other))
  ))
  const relevant = [...others, ...missing]
  return relevant.filter((miss) => !relevant.some((other) => isTry(other.matched ?? []) && startsNewTry(getStartTick(other), miss)))
}

function isCloser(miss: StageMissCandidate, current: StageMissCandidate): boolean {
  if (isPartOf(current.matched ?? [], miss.matched ?? [])) return true
  if (isPartOf(miss.matched ?? [], current.matched ?? [])) return false
  const excess = getExcess(miss) - getExcess(current)
  if (excess !== 0) return excess < 0
  return getStartTick(miss) > getStartTick(current)
}

function isSameSlowStep(first: StageMissCandidate, second: StageMissCandidate): boolean {
  return first.check === SEQUENCE_CHECK.DIRECTION_STEP_GAP
    && second.check === SEQUENCE_CHECK.DIRECTION_STEP_GAP
    && getTicks(first).join() === getTicks(second).join()
}

function keepClosest(misses: readonly StageMissCandidate[]): StageMissCandidate[] {
  const closest = new Map<string, StageMissCandidate>()
  for (const miss of misses) {
    const key = `${miss.check}:${miss.tick}`
    const current = closest.get(key)
    if (!current || isCloser(miss, current)) closest.set(key, miss)
  }
  // When forms diverge, report the first late direction.
  const kept = [...closest.values()].filter((miss, _, all) => !all.some((other) => isSameSlowStep(miss, other) && other.tick < miss.tick))
  return kept
    .filter((miss) => !kept.some((other) => other.check === miss.check && isPartOf(getStageInputs(miss), getStageInputs(other))))
    .sort((first, second) => first.tick - second.tick || getStartTick(first) - getStartTick(second))
}

function getMissedInputs(miss: StageMissCandidate): MatchedInput[] {
  return sortMatched([...(miss.prefix?.matched ?? []), ...getStageInputs(miss)])
}

function toMissedCheck({ check, stage, tick, actual, allowed, inputs, span }: StageMissCandidate): MissedCheck {
  return { check, stage, tick, actual, allowed, ...(inputs ? { inputs } : {}), ...(span ? { span } : {}) }
}

function toStageTimings(candidate: CandidateMatch | undefined, extensions: SequenceEngineExtensions): StageTiming[] {
  if (!candidate) return []
  const { command, stages } = candidate
  const definitions = command.stages
  return stages.map(({ matched, startTick, endTick, inputTick = endTick, gapFromPrevious, holdRules = [] }, index) => {
    const definition = definitions[index]
    return {
      startTick,
      inputTick,
      endTick,
      gapFromPrevious,
      ...pickGapBounds(definition ?? {}),
      idealGapFromPrevious: definition?.minGapFromPrevious === undefined ? undefined : getIdealGap(definition, definitions[index - 1], extensions),
      holds: holdRules.map(({ input, minFrames, maxFrames, hold }) => ({ input, heldFrames: hold.heldFrames, span: getHoldSpan(hold), minFrames, maxFrames })),
      ...extensions.features.reduce<Partial<StageTiming>>((timing, feature) => ({ ...timing, ...feature.measure?.(command, { matched }) }), {}),
    }
  })
}

function toButtonWindows(command: CompiledCommand, run: MatchRun, prefix?: CandidateMatch, current?: StageMatch | StagePartial): Pick<TargetAnalysis, 'buttonWindows'> {
  const stages = [...(prefix?.stages ?? []), ...(current ? [current] : [])]
  const buttonWindows = stages.flatMap((match, stage) => (
    run.extensions.constraints.flatMap((constraint) => constraint.measureButtonWindow?.(command, stage, match, run) ?? [])
  ))
  return buttonWindows.length > 0 ? { buttonWindows } : {}
}

function isTry(matched: readonly MatchedInput[]): boolean {
  return getDirections(matched).length >= MIN_TRY_DIRECTIONS
}

// A stray opening can overlap a later step.
function isTryMiss(miss: StageMissCandidate): boolean {
  if (!isMissingDirection(miss)) return isTry(getMissedInputs(miss))
  const { matched = [], matchedAfterSkip = [], stepsInTime } = miss
  const earlier = matched.slice(0, -1)
  const [previous, skippedTo] = [earlier.at(-1), matched.at(-1)]
  const isRepeat = previous !== undefined && skippedTo !== undefined && getMatchedInputName(previous) === getMatchedInputName(skippedTo)
  const continuesMotion = matchedAfterSkip.length > 0 || (getExcess(miss) === SINGLE_SKIPPED_STEP && !isRepeat)
  if (stepsInTime === undefined && continuesMotion) return isTry(getMissedInputs(miss))
  return isTry([...(miss.prefix?.matched ?? []), ...(stepsInTime === undefined ? earlier : matched.slice(0, stepsInTime))])
}

// A tap this late is likely movement.
const MAX_LATE_TAP_FRAMES = 30
const TAP_GAP_CHECKS: readonly string[] = [SEQUENCE_CHECK.DOUBLE_TAP_NEUTRAL, SEQUENCE_CHECK.DIRECTION_STEP_GAP]

// A missed double tap’s second tap can start the next try.
function findLateTap({ stages }: CompiledCommand, misses: readonly StageMissCandidate[], firstTick: number): FailedTry | undefined {
  for (const miss of misses) {
    const tapFrames = stages[miss.stage]?.doubleTapFrames
    if (tapFrames === undefined || !TAP_GAP_CHECKS.includes(miss.check) || miss.tick !== firstTick || miss.actual > MAX_LATE_TAP_FRAMES) continue
    const matched = getMissedInputs(miss)
    const earlierTaps = getDirections(matched).filter(({ startTick }) => startTick < firstTick)
    if (earlierTaps.length > 0 && earlierTaps.every(({ startTick, endTick }) => endTick - startTick < tapFrames)) {
      return { stage: miss.stage, matched, missed: [toMissedCheck(miss)] }
    }
  }
  return undefined
}

const MIN_SEARCH_FRAMES = 300

function findLastChangeTick({ window: { samples, fromTick } }: MatchRun): number {
  for (let index = samples.length - 1; index > 0; index -= 1) {
    const [previous, sample] = [samples[index - 1], samples[index]]
    if (previous && sample && !(sameDirection(previous.direction, sample.direction) && sameButtons(previous.held, sample.held))) return sample.tick
  }
  return fromTick
}

// Bound each search from the last change so pauses keep the latest try.
function limitSearch(run: MatchRun, historyFrames: number): MatchRun {
  const { window } = run
  const fromTick = findLastChangeTick(run) - Math.max(MIN_SEARCH_FRAMES, historyFrames)
  if (fromTick <= (window.samples[0]?.tick ?? window.fromTick)) return run
  return { ...run, window: { ...window, fromTick, samples: window.samples.slice(findSampleIndex(window.samples, fromTick)) } }
}

type LatestTry = { analysis: TargetAnalysis; tryStartTick: number; isTry: boolean; nextStartTick?: number; lateTap?: FailedTry }
type HistoryFrames = (command: CompiledCommand) => number | undefined

function analyzeLatestTry(command: CompiledCommand, run: MatchRun, getHistoryFrames: HistoryFrames): LatestTry {
  const historyFrames = getHistoryFrames(command)
  const search = historyFrames === undefined ? run : limitSearch(run, historyFrames)
  const { completed, misses, nodesByStage } = searchCommand(command, search)
  const stageCount = command.stages.length
  const startTick = findStartTick(command, run)
  const [first, ...others] = completed
  if (first) {
    const best = others.reduce((current, candidate) => isBetter(candidate, current) ? candidate : current, first)
    const firstTick = startTick ?? best.startTick
    const analysis = {
      commandId: command.id,
      completed: true,
      stage: stageCount,
      stageCount,
      matched: best.matched,
      stageTimings: toStageTimings(best, run.extensions),
      ...toButtonWindows(command, run, best),
      startTick: firstTick,
      totalFrames: best.endTick - firstTick + 1,
      earlyInputs: best.earlyInputs.length > 0 ? best.earlyInputs : undefined,
      readerData: best.readerData,
    }
    return { analysis, tryStartTick: best.startTick, isTry: true, lateTap: findLateTap(command, misses, best.startTick) }
  }

  const stage = nodesByStage.length - 1
  const [furthest] = (nodesByStage.at(-1) ?? [])
    .map(({ prefix, partial, earlyInputs }) => ({
      matched: sortMatched([...(prefix?.matched ?? []), ...(partial?.matched ?? [])]),
      prefix,
      earlyInputs,
      partial,
    }))
    .sort((left, right) => right.matched.length - left.matched.length)
  const progress = furthest?.matched ?? []
  const missed = keepClosest(dropUnneededMisses(misses.filter((miss) => miss.stage === stage), progress.filter((entry) => !getButtonInput(entry))))
  const lastMiss = missed.at(-1)
  const missedInputs = lastMiss ? getMissedInputs(lastMiss) : []
  const progressTick = getFirstTick(progress)
  const isNewTry = lastMiss === undefined || (isTry(progress) && startsNewTry(progressTick, lastMiss))
  const hasMoreDirections = lastMiss !== undefined && isMissingDirection(lastMiss) && getDirections(missedInputs).length >= getDirections(progress).length
  const usesMiss = !isNewTry && (missedInputs.length > progress.length || hasMoreDirections)
  const directionsComplete = !usesMiss && furthest?.partial?.isFinished === true
  const prefix = usesMiss ? lastMiss?.prefix : furthest?.prefix
  const finishedDirections = directionsComplete ? furthest.partial : undefined
  const current = usesMiss ? lastMiss?.stageMatch : finishedDirections
  const analysis: TargetAnalysis = {
    commandId: command.id,
    completed: false,
    stage,
    ...(directionsComplete ? { directionsComplete } : {}),
    stageCount,
    matched: usesMiss ? missedInputs : progress,
    stageTimings: toStageTimings(prefix, run.extensions),
    ...toButtonWindows(command, run, prefix, current),
    startTick,
    earlyInputs: furthest && furthest.earlyInputs.length > 0 ? furthest.earlyInputs : undefined,
    missed: isNewTry ? undefined : missed.map((miss) => toMissedCheck(miss)),
  }
  const lastMissedTick = getDirections(missedInputs).at(-1)?.startTick ?? progressTick
  const isBeforeNextTry = lastMiss !== undefined && usesMiss && progress.length > 0 && progressTick > lastMissedTick && startsNewTry(progressTick, lastMiss)
  const tryStartTick = isNewTry ? progressTick : getFirstTick(missedInputs)
  // Check for tries before the bounded window.
  return {
    analysis,
    tryStartTick: Number.isFinite(tryStartTick) || search === run ? tryStartTick : search.window.fromTick,
    isTry: usesMiss && lastMiss ? isTryMiss(lastMiss) : isTry(progress),
    nextStartTick: isBeforeNextTry ? progressTick : undefined,
  }
}

function endRunBefore(run: MatchRun, tick: number): MatchRun {
  const { samples, allSamples } = run.window
  const isBefore = (sample: { tick: number }) => sample.tick < tick
  const window = { ...run.window, samples: samples.filter((sample) => isBefore(sample)), allSamples: allSamples.filter((sample) => isBefore(sample)), toTick: tick - 1 }
  return { ...run, window, currentTick: tick - 1 }
}

function givesUpMidway({ window }: MatchRun, matched: readonly MatchedInput[]): boolean {
  const directions = getDirections(matched)
  const isMatched = (tick: number) => directions.some(({ startTick, endTick }) => tick >= startTick && tick <= endTick)
  const firstTick = getFirstTick(matched)
  let isStray = false
  for (const { tick, direction, facing } of window.samples) {
    if (tick < firstTick) continue
    const isNeutral = getDirectionStep(direction, facing) === DIRECTION_STEP.NEUTRAL
    if (isNeutral && isStray && directions.filter(({ startTick }) => startTick < tick).length >= MIN_TRY_DIRECTIONS) return true
    isStray = !isNeutral && !isMatched(tick)
  }
  return false
}

// A continuous motion can roll into a valid attempt.
function endsWithPause({ window, config }: MatchRun, matched: readonly MatchedInput[]): boolean {
  const lastDirectionTick = getDirections(matched).at(-1)?.startTick ?? window.fromTick
  const steps = window.samples.filter(({ tick }) => tick >= lastDirectionTick).map(({ direction, facing }) => getDirectionStep(direction, facing))
  const [firstHeld, ...held] = steps.slice(-config.directionStepGapFrames - 1)
  return steps.includes(DIRECTION_STEP.NEUTRAL) || (held.length === config.directionStepGapFrames && held.every((step) => step === firstHeld))
}

type EarlierTriesCache = WeakMap<InputHistorySample<SignFacing>, {
  first: InputHistorySample<SignFacing> | undefined
  fromTick: number
  tries: FailedTry[]
}>

function findEarlierTries(
  command: CompiledCommand,
  run: MatchRun,
  { tryStartTick, lateTap }: LatestTry,
  cache: EarlierTriesCache | undefined,
  getHistoryFrames: HistoryFrames,
): FailedTry[] {
  let startTick = tryStartTick
  const { inputHistory } = run.player
  const { fromTick } = run.window
  const first = inputHistory[findSampleIndex(inputHistory, fromTick)]
  const pending: { last: InputHistorySample<SignFacing> | undefined; failed?: FailedTry }[] = []
  let tries: FailedTry[] = []
  while (Number.isFinite(startTick) && startTick > fromTick) {
    const last = findPreviousSample(inputHistory, startTick)
    const saved = last && cache?.get(last)
    if (saved?.first === first && saved?.fromTick === fromTick) {
      tries = saved.tries
      break
    }
    const earlierRun = endRunBefore(run, startTick)
    const earlier = analyzeLatestTry(command, earlierRun, getHistoryFrames)
    // Exclude the next opening so this failure stays visible.
    if (earlier.nextStartTick !== undefined) {
      startTick = earlier.nextStartTick
      continue
    }
    const { completed, stage, matched, missed, directionsComplete } = earlier.analysis
    if (completed) break
    const failed = earlier.isTry && (endsWithPause(earlierRun, matched) || givesUpMidway(earlierRun, matched)) ? { stage, matched, missed, directionsComplete } : undefined
    pending.push({ last, failed })
    startTick = earlier.tryStartTick
  }
  for (const { last, failed } of pending.reverse()) {
    if (failed) tries = [...tries, failed]
    if (last) cache?.set(last, { first, fromTick, tries })
  }
  const usedTicks = getDirections(tries.at(-1)?.matched ?? []).map((direction) => direction.startTick)
  const isOwnTry = lateTap && !getDirections(lateTap.matched).some((direction) => usedTicks.includes(direction.startTick))
  return isOwnTry ? [...tries, lateTap] : tries
}

export function createTargetAnalysis(cachesEarlierTries: boolean, getHistoryFrames: HistoryFrames) {
  const caches = new WeakMap<MatchRun['config'], WeakMap<CompiledCommand, EarlierTriesCache>>()
  return (command: CompiledCommand, run: MatchRun): TargetAnalysis => {
    let cache: EarlierTriesCache | undefined
    if (cachesEarlierTries && run.attemptStartTick !== undefined) {
      const commands = caches.get(run.config) ?? new WeakMap()
      cache = commands.get(command) ?? new WeakMap()
      commands.set(command, cache)
      caches.set(run.config, commands)
    }
    const latest = analyzeLatestTry(command, run, getHistoryFrames)
    const earlierTries = findEarlierTries(command, run, latest, cache, getHistoryFrames)
    return earlierTries.length > 0 ? { ...latest.analysis, earlierTries } : latest.analysis
  }
}
