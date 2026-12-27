import { getButtonInput, MATCHED_INPUT_KIND, type MatchedInput } from '@/engine'
import type { CandidateMatch } from './types'

type DirectionRange = { startTick: number; endTick: number }

// Earlier stages of a chain are finished moves of their own.
export function getFinalStage(entries: readonly MatchedInput[]): MatchedInput[] {
  const finalStage = Math.max(...entries.map((entry) => entry.stage))
  return entries.filter((entry) => entry.stage === finalStage)
}

export function coversDirections(entries: readonly MatchedInput[], used: readonly DirectionRange[]): boolean {
  const directions = getDirections(entries)
  return used.every((range) => directions.some(({ startTick, endTick }) => startTick <= range.endTick && endTick >= range.startTick))
}

export function getLeniencies({ stages }: CandidateMatch): string[] {
  return [...new Set(stages.flatMap(({ leniencies = [] }) => leniencies))]
}

export function getButtonInputs(entries: readonly MatchedInput[]) {
  return entries.flatMap((entry) => getButtonInput(entry) ?? [])
}

export function getDirections(entries: readonly MatchedInput[]): DirectionRange[] {
  return entries.flatMap((entry) => {
    if (entry.kind === MATCHED_INPUT_KIND.DIRECTION) return [{ startTick: entry.tick, endTick: entry.tick + entry.durationFrames - 1 }]
    if (entry.kind === MATCHED_INPUT_KIND.HOLD && entry.inputKind === MATCHED_INPUT_KIND.DIRECTION) {
      return [{ startTick: entry.startTick, endTick: entry.endTick ?? Number.POSITIVE_INFINITY }]
    }
    return []
  })
}
