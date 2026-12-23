import { DIRECTION_PATTERN_KIND, type DirectionPatternMap } from '../command'
import { mergePartials } from '../partials'
import { mergeReaderData } from '../reader-data'
import type { DirectionPatternMatcher, MatchContext, SampleWindow, StageMatch, StageMatchResult, StageMiss, StagePartial } from '../types'

type AlternativesPattern = DirectionPatternMap[typeof DIRECTION_PATTERN_KIND.ALTERNATIVES]

function matchAlternativesPattern(
  pattern: AlternativesPattern,
  window: SampleWindow,
  context: MatchContext,
): StageMatchResult {
  const matches: StageMatch[] = []
  const partials: StagePartial[] = []
  const openTicks: number[] = []
  const misses: StageMiss[] = []
  for (const [patternIndex, alternative] of pattern.patterns.entries()) {
    const result = context.patterns.match(alternative, window, context)
    const tag = { patternIndex, patternKind: alternative.kind }
    const tagged = <T extends { readerData?: Record<string, unknown> }>(entry: T): T => ({
      ...entry,
      readerData: mergeReaderData(entry.readerData, tag),
    })
    matches.push(...result.matches.map((match) => tagged(match)))
    if (result.partial) partials.push(tagged(result.partial))
    if (result.misses) misses.push(...result.misses.map((entry) => tagged(entry)))
    else openTicks.push(...[...result.matches, result.partial].flatMap((entry) => entry?.startTick ?? []))
  }
  matches.sort((first, second) => first.endTick - second.endTick)
  // Wait for live alternatives before reporting a miss.
  const missed = misses.filter((entry) => openTicks.every((tick) => tick > entry.tick))
  return { matches, partial: mergePartials(partials), misses: missed.length > 0 ? missed : undefined }
}

export const alternativesPatternMatcher: DirectionPatternMatcher<AlternativesPattern> = {
  kind: DIRECTION_PATTERN_KIND.ALTERNATIVES,
  validate(pattern, commandId, patterns) {
    const alternatives = pattern.patterns
    if (!Array.isArray(alternatives) || alternatives.length === 0) {
      throw new Error(`Command “${commandId}” has no alternative direction patterns.`)
    }
    return {
      kind: DIRECTION_PATTERN_KIND.ALTERNATIVES,
      patterns: alternatives.map((alternative: unknown) => patterns.validate(alternative, commandId)),
    }
  },
  match: matchAlternativesPattern,
  describe(pattern, patterns) {
    return { pattern: pattern.kind, alternatives: pattern.patterns.map((alternative) => patterns.describe(alternative)) }
  },
  requiredHistoryFrames(pattern, patterns) {
    return pattern.patterns.reduce((max, alternative) => Math.max(max, patterns.requiredHistoryFrames(alternative)), 0)
  },
  idealFrames(pattern, patterns) {
    return Math.min(...pattern.patterns.map((alternative) => patterns.idealFrames(alternative)))
  },
}
