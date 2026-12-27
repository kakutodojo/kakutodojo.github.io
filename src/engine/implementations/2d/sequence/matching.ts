import { getButtonInput, MATCHED_INPUT_KIND, type MatchedInput, type PlayerState } from '@/engine'
import type { EarlyInput } from '@/engine/observers/input-analysis'
import type { SignFacing } from '../directions'
import { compareButtonPriority } from './button-priority'
import { DEFAULT_PRIORITY } from './command'
import { getDirections, getLeniencies } from './matched-inputs'
import { getEarliestTick } from './partials'
import type { SequenceReaderConfig } from './presets'
import { mergeReaderData } from './reader-data'
import type {
  CandidateMatch,
  CompiledCommand,
  CompiledStage,
  ConstraintResult,
  MatchConstraint,
  MatchContext,
  SampleWindow,
  SequenceEngineExtensions,
  StageMatch,
  StageMatchResult,
  StageMiss,
  StageMissCandidate,
  StagePartial,
} from './types'

const CANDIDATE_KEY_SEPARATOR = ':'

type StageCandidates = {
  matches: StageMatch[]
  partial?: StagePartial
  misses: StageMiss[]
}

type SearchNode = {
  prefix?: CandidateMatch
  partial?: StagePartial
  earlyInputs: EarlyInput[]
  opensAt?: number
}

type SearchResult = {
  completed: CandidateMatch[]
  misses: StageMissCandidate[]
  nodesByStage: SearchNode[][]
}

export type MatchRun = {
  window: SampleWindow
  player: PlayerState<SignFacing>
  currentTick: number
  minSampleTick: number
  attemptStartTick?: number
  config: SequenceReaderConfig
  extensions: SequenceEngineExtensions
}

// Held directions carry into the attempt. Held buttons need a new press.
function getAttemptSamples(history: SampleWindow['allSamples'], startTick: number): SampleWindow['allSamples'] {
  const startIndex = history.findIndex(({ tick }) => tick >= startTick)
  if (startIndex < 0) return []
  const samples = history.slice(startIndex)
  const [first] = samples
  if (first?.tick !== startTick) return samples
  const previous = history[startIndex - 1]
  const heldBefore = previous?.tick === startTick - 1 ? previous.held : []
  samples[0] = { ...first, pressed: first.pressed.filter((button) => !heldBefore.includes(button)), released: [] }
  return samples
}

export function createMatchRun(
  player: PlayerState<SignFacing>,
  { tick, minSampleTick }: { tick: number; minSampleTick?: number },
  config: SequenceReaderConfig,
  extensions: SequenceEngineExtensions,
): MatchRun {
  const allSamples = minSampleTick === undefined ? player.inputHistory : getAttemptSamples(player.inputHistory, minSampleTick)
  const fromTick = minSampleTick ?? allSamples[0]?.tick ?? tick
  return {
    window: {
      samples: allSamples.filter((sample) => sample.tick <= tick),
      allSamples,
      fromTick,
      toTick: tick,
    },
    player,
    currentTick: tick,
    minSampleTick: fromTick,
    attemptStartTick: minSampleTick,
    config,
    extensions,
  }
}

function uniqueStrings(values: readonly string[]): string[] {
  return [...new Set(values)]
}

export function getMatchedEntryTick(entry: MatchedInput): number {
  if (entry.kind === MATCHED_INPUT_KIND.HOLD) return entry.startTick
  return entry.tick
}

export function sortMatched(entries: readonly MatchedInput[]): MatchedInput[] {
  return [...entries].sort((first, second) => getMatchedEntryTick(first) - getMatchedEntryTick(second))
}

function getTimingOriginTick(
  extensions: SequenceEngineExtensions,
  command: CompiledCommand,
  stage: number,
  context: MatchContext,
): number {
  const origin = extensions.origins.find((candidate) => (
    candidate.appliesTo ? candidate.appliesTo(command, stage) : true
  ))
  return origin?.originTick(command, stage, context) ?? context.minSampleTick
}

function makeStageContext(
  command: CompiledCommand,
  stageIndex: number,
  prefix: CandidateMatch | undefined,
  run: MatchRun,
): MatchContext {
  return {
    command,
    stageIndex,
    player: run.player,
    currentTick: run.currentTick,
    minSampleTick: run.minSampleTick,
    attemptStartTick: run.attemptStartTick,
    config: run.config,
    fromTick: prefix ? prefix.endTick + 1 : run.window.fromTick,
    previousStageEndTick: prefix?.endTick,
    previousMatched: prefix?.matched ?? [],
    patterns: run.extensions.patterns,
  }
}

function getInputTick(stageMatch: StageMatch): number {
  return stageMatch.inputTick ?? stageMatch.endTick
}

export function getFirstTick(matched: readonly MatchedInput[]): number {
  return Math.min(...matched.map((entry) => getMatchedEntryTick(entry)))
}

export function isPartOf(part: readonly MatchedInput[], whole: readonly MatchedInput[]): boolean {
  const ticks = whole.map((entry) => getMatchedEntryTick(entry))
  return part.length < whole.length && part.every((entry) => ticks.includes(getMatchedEntryTick(entry)))
}

function getStagePartial(
  result: StageMatchResult,
  other: StageMatchResult,
): StagePartial | undefined {
  const { partial } = result
  const required = result.matches.filter((match) => !match.optional)
  const last = required.at(-1)
  // Prefer a complete form when alternatives end on the same tick.
  const latest = required.find((match) => !match.lacksDiagonal && match.endTick === last?.endTick && match.startTick >= last.startTick) ?? last
  const isNewer = partial && latest && getFirstTick(partial.matched) > latest.startTick && !isPartOf(partial.matched, latest.matched)
  if (partial && (!latest || isNewer)) return partial
  if (!latest || other.matches.some((match) => !match.optional)) return undefined
  const { matched, lacksDiagonal, startsAtButton } = latest
  return { matched, lacksDiagonal, isFinished: !lacksDiagonal, startTick: startsAtButton ? undefined : Math.min(...required.map((match) => match.startTick)) }
}

function combineStageResults(
  first: StageMatchResult,
  second: StageMatchResult,
  requiredEndTick?: number,
): Omit<StageCandidates, 'misses'> {
  const matches: StageMatch[] = []
  for (const firstMatch of first.matches) {
    for (const secondMatch of second.matches) {
      const endTick = Math.max(firstMatch.endTick, secondMatch.endTick)
      if (requiredEndTick !== undefined && endTick !== requiredEndTick) continue
      matches.push({
        matched: sortMatched([...firstMatch.matched, ...secondMatch.matched]),
        startTick: firstMatch.startsAtButton
          ? secondMatch.startTick
          : Math.min(firstMatch.startTick, secondMatch.startTick),
        endTick,
        inputTick: Math.max(getInputTick(firstMatch), getInputTick(secondMatch)),
        leniencyRequests: uniqueStrings([...(firstMatch.leniencyRequests ?? []), ...(secondMatch.leniencyRequests ?? [])]),
        heldUntilTick: firstMatch.heldUntilTick,
        optional: firstMatch.optional || secondMatch.optional,
        priority: firstMatch.priority ?? secondMatch.priority,
        readerData: mergeReaderData(firstMatch.readerData, secondMatch.readerData),
        holdRules: [...(firstMatch.holdRules ?? []), ...(secondMatch.holdRules ?? [])],
      })
    }
  }
  const firstPartial = getStagePartial(first, second)
  const secondPartial = getStagePartial(second, first)
  if (!firstPartial && !secondPartial) return { matches }
  return {
    matches,
    partial: {
      matched: sortMatched([...(firstPartial?.matched ?? []), ...(secondPartial?.matched ?? [])]),
      startTick: getEarliestTick([firstPartial?.startTick, secondPartial?.startTick]),
      lacksDiagonal: firstPartial?.lacksDiagonal,
      isFinished: firstPartial?.isFinished && secondPartial === undefined,
      readerData: mergeReaderData(firstPartial?.readerData, secondPartial?.readerData),
    },
  }
}

function combineButtonResults(first: StageMatchResult, second: StageMatchResult): StageMatchResult {
  const { matches, partial } = combineStageResults(first, second)
  return {
    // Aliases can let two events match the same button.
    matches: matches.filter(({ matched }) => {
      const buttons = matched.flatMap((entry) => getButtonInput(entry)?.button ?? [])
      return new Set(buttons).size === buttons.length
    }),
    partial,
  }
}

function getStageCandidates(
  stage: CompiledStage,
  matchContext: MatchContext,
  run: MatchRun,
  requiredEndTick: number | undefined,
): StageCandidates {
  const window = { ...run.window, fromTick: matchContext.fromTick }
  const buttonResults = stage.buttons?.map((event) => (
    run.extensions.buttonMatchers.require(event.trigger.kind).match(event, window, matchContext)
  )) ?? []
  const buttonResult = buttonResults.length > 0 ? buttonResults.reduce((combined, result) => combineButtonResults(combined, result)) : undefined
  if (requiredEndTick !== undefined && buttonResult?.matches.length === 0) return { matches: [], misses: [] }
  const directionContext = buttonResult ? matchContext : { ...matchContext, requiredEndTick }
  const directionResult = stage.directions
    ? matchContext.patterns.match(stage.directions, window, directionContext)
    : undefined

  const misses = [directionResult, ...buttonResults].flatMap((result) => result?.misses ?? [])
  const combined = directionResult && buttonResult
    ? combineStageResults(directionResult, buttonResult, requiredEndTick)
    : {
      matches: (directionResult?.matches ?? buttonResult?.matches ?? [])
        .filter((match) => requiredEndTick === undefined || match.endTick === requiredEndTick),
      partial: directionResult?.partial ?? buttonResult?.partial,
    }
  // Equal matches keep the first, so check stronger buttons first.
  combined.matches.sort((first, second) => (
    first.endTick - second.endTick
      || first.startTick - second.startTick
      || compareButtonPriority(first.matched, second.matched, run.config.buttonPriority)
  ))
  return { ...combined, misses }
}

function buildCandidate(
  command: CompiledCommand,
  prefix: CandidateMatch | undefined,
  stageMatch: StageMatch,
  currentStage: number,
): CandidateMatch {
  return {
    command,
    stages: [...(prefix?.stages ?? []), stageMatch],
    currentStage,
    matched: sortMatched([...(prefix?.matched ?? []), ...stageMatch.matched]),
    startTick: prefix?.startTick ?? stageMatch.startTick,
    endTick: stageMatch.endTick,
    earlyInputs: prefix?.earlyInputs ?? [],
    readerData: mergeReaderData(prefix?.readerData, stageMatch.readerData),
  }
}

function runConstraints(
  candidate: CandidateMatch,
  stageMatch: StageMatch,
  context: MatchContext,
  constraints: readonly MatchConstraint[],
): { check: string; result: Extract<ConstraintResult, { ok: false }> } | undefined {
  for (const constraint of constraints) {
    const result = constraint.check(candidate, context)
    if (!result.ok) return { check: constraint.id, result }
    if (result.leniencies?.length) stageMatch.leniencies = uniqueStrings([...(stageMatch.leniencies ?? []), ...result.leniencies])
  }
  return undefined
}

function addEarlyInput(earlyInputs: readonly EarlyInput[], stageMatch: StageMatch, framesEarly: number): EarlyInput[] {
  const inputTick = getInputTick(stageMatch)
  const matched = sortMatched(stageMatch.matched)
  const completing = matched.filter((entry) => getMatchedEntryTick(entry) === inputTick)
  const input = completing.find((entry) => entry.kind !== MATCHED_INPUT_KIND.DIRECTION) ?? completing[0] ?? matched.at(-1)
  const isKnown = earlyInputs.some(({ inputs }) => inputs.some((known) => (
    known.kind === input?.kind && getMatchedEntryTick(known) === getMatchedEntryTick(input)
  )))
  if (!input || isKnown) return [...earlyInputs]
  const inputs = getButtonInput(input) ? matched.filter((entry) => getButtonInput(entry)) : [input]
  return [...earlyInputs, { inputs, framesEarly }]
}

function getFinalDirectionTick({ stages }: CandidateMatch): number {
  return getDirections(stages.at(-1)?.matched ?? []).at(-1)?.startTick ?? 0
}

function countRepeatedNonFreshDirections({ stages }: CandidateMatch): number {
  const entries = (stages.at(-1)?.matched ?? []).filter((entry) => entry.kind === MATCHED_INPUT_KIND.DIRECTION)
  let repeats = 0
  for (let index = 1; index < entries.length; index += 1) {
    const previous = entries[index - 1]
    const entry = entries[index]
    if (previous && entry && entry.step === previous.step && !entry.fresh) repeats += 1
  }
  return repeats
}

export function isPreferred(candidate: CandidateMatch, current: CandidateMatch): boolean {
  const leniencyDifference = getLeniencies(candidate).length - getLeniencies(current).length
  if (leniencyDifference !== 0) return leniencyDifference < 0
  const startDifference = (candidate.stages.at(-1)?.startTick ?? 0) - (current.stages.at(-1)?.startTick ?? 0)
  if (startDifference !== 0) return startDifference > 0
  const finalDifference = getFinalDirectionTick(candidate) - getFinalDirectionTick(current)
  if (finalDifference !== 0) return finalDifference > 0
  return countRepeatedNonFreshDirections(candidate) < countRepeatedNonFreshDirections(current)
}

function sharesDirection(first: StageMatch, second: StageMatch): boolean {
  const directions = getDirections(second.matched)
  return getDirections(first.matched).some(({ startTick }) => directions.some((direction) => direction.startTick === startTick))
}

type SearchFilter = {
  endTick?: number
  isUsable?: (candidate: CandidateMatch) => boolean
}

// One candidate per stage, end tick, and constraint variant bounds the search.
export function searchCommand(
  command: CompiledCommand,
  run: MatchRun,
  { endTick, isUsable = () => true }: SearchFilter = {},
): SearchResult {
  const misses: StageMissCandidate[] = []
  const nodesByStage: SearchNode[][] = []
  const constraints = run.extensions.constraints.filter((constraint) => constraint.appliesTo(command))
  let prefixes: (CandidateMatch | undefined)[] = [undefined]

  for (const [stageIndex, stage] of command.stages.entries()) {
    const passed = new Map<string, CandidateMatch>()
    const requiredEndTick = stageIndex === command.stages.length - 1 ? endTick : undefined
    nodesByStage.push(prefixes.map((prefix) => {
      const context = makeStageContext(command, stageIndex, prefix, run)
      const stageCandidates = getStageCandidates(stage, context, run, requiredEndTick)
      const originTick = getTimingOriginTick(run.extensions, command, stageIndex, context)
      const addMiss = (miss: StageMiss) => misses.push({ ...miss, stage: stageIndex, prefix })
      for (const miss of stageCandidates.misses) addMiss(miss)
      const passedRequired: StageMatch[] = []
      let earlyInputs = prefix?.earlyInputs ?? []
      for (const rawStageMatch of stageCandidates.matches) {
        if (rawStageMatch.optional && passedRequired.some((match) => sharesDirection(match, rawStageMatch))) continue
        const stageMatch: StageMatch = { ...rawStageMatch, gapFromPrevious: getInputTick(rawStageMatch) - originTick }
        const candidate = { ...buildCandidate(command, prefix, stageMatch, stageIndex), earlyInputs }
        const failure = runConstraints(candidate, stageMatch, context, constraints)
        if (failure) {
          if (stageMatch.optional) continue
          const { check, result } = failure
          if ('framesEarly' in result) earlyInputs = addEarlyInput(earlyInputs, stageMatch, result.framesEarly)
          else addMiss({
            check: result.check ?? check,
            tick: candidate.endTick,
            actual: result.actual,
            allowed: result.allowed,
            direction: result.direction,
            matched: stageMatch.matched,
            readerData: stageMatch.readerData,
          })
          continue
        }
        if (!isUsable(candidate)) continue
        if (!stageMatch.optional) passedRequired.push(stageMatch)
        const key = [candidate.endTick, stageMatch.priority ?? DEFAULT_PRIORITY, ...constraints.map((constraint) => constraint.getVariant?.(candidate) ?? '')].join(CANDIDATE_KEY_SEPARATOR)
        const current = passed.get(key)
        if (!current || isPreferred(candidate, current)) passed.set(key, candidate)
      }
      const openTicks = constraints.flatMap((constraint) => constraint.opensAt?.(command, stageIndex, originTick) ?? [])
      return {
        prefix,
        partial: stageCandidates.partial,
        earlyInputs,
        opensAt: openTicks.length > 0 ? Math.max(...openTicks) : undefined,
      }
    }))
    prefixes = [...passed.values()].sort((first, second) => first.endTick - second.endTick)
    if (prefixes.length === 0) break
  }

  return { completed: prefixes.flatMap((candidate) => candidate ?? []), misses, nodesByStage }
}
