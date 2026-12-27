import { DIRECTION_PATTERN_KIND, type DirectionPatternMap } from '../command'
import { getFirstTick } from '../matched-inputs'
import { mergePartials } from '../partials'
import { mergeReaderData } from '../reader-data'
import type { DirectionPatternMatcher, MatchContext, SampleWindow, StageMatch, StageMatchResult, StageMiss, StagePartial } from '../types'

type AlternativesPattern = DirectionPatternMap[typeof DIRECTION_PATTERN_KIND.ALTERNATIVES]

type FormSpan = { startTick: number; endTick?: number; steps: number }

function hidesMiss({ startTick, endTick, steps }: FormSpan, { tick, matched = [] }: StageMiss): boolean {
  const isLaterTry = endTick !== undefined && getFirstTick(matched) > endTick
  return startTick <= tick && steps >= matched.length && !isLaterTry
}

function matchAlternativesPattern(
  pattern: AlternativesPattern,
  window: SampleWindow,
  context: MatchContext,
): StageMatchResult {
  const matches: StageMatch[] = []
  const partials: StagePartial[] = []
  const spans: FormSpan[] = []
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
    spans.push(...result.matches.map(({ startTick, endTick, matched }) => ({ startTick, endTick, steps: matched.length })))
    if (result.misses) misses.push(...result.misses.map((entry) => tagged(entry)))
    else if (result.partial?.startTick !== undefined) spans.push({ startTick: result.partial.startTick, steps: result.partial.matched.length })
  }
  matches.sort((first, second) => first.endTick - second.endTick)
  const missed = misses.filter((miss) => !spans.some((span) => hidesMiss(span, miss)))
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
