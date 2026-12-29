import { BUTTON_EDGE, getButtonInput, MATCHED_INPUT_KIND, type MatchedInput } from '@/engine'
import type { MeasuredButton, TickSpan } from '@/engine/observers/input-analysis'

// A lone direction is likely movement.
export const MIN_TRY_DIRECTIONS = 2

export function getMatchedEntryTick(entry: MatchedInput): number {
  return entry.kind === MATCHED_INPUT_KIND.HOLD ? entry.startTick : entry.tick
}

export function getHoldSpan({ startTick, endTick, heldFrames }: Extract<MatchedInput, { kind: typeof MATCHED_INPUT_KIND.HOLD }>): TickSpan {
  return { startTick, endTick: endTick ?? startTick + heldFrames - 1 }
}

export function getFirstTick(matched: readonly MatchedInput[]): number {
  return Math.min(...matched.map((entry) => getMatchedEntryTick(entry)))
}

// Earlier stages of a chain are finished moves of their own.
export function getFinalStage(entries: readonly MatchedInput[]): MatchedInput[] {
  const finalStage = Math.max(...entries.map((entry) => entry.stage))
  return entries.filter((entry) => entry.stage === finalStage)
}

export function coversDirections(entries: readonly MatchedInput[], used: readonly TickSpan[]): boolean {
  const directions = getDirections(entries)
  return used.every((range) => directions.some(({ startTick, endTick }) => startTick <= range.endTick && endTick >= range.startTick))
}

export function getButtonInputs(entries: readonly MatchedInput[]) {
  return entries.flatMap((entry) => getButtonInput(entry) ?? [])
}

export function measureButtons(entries: readonly MatchedInput[], atTicks?: readonly number[]): MeasuredButton[] {
  return entries.flatMap((entry) => {
    const input = getButtonInput(entry)
    if (!input || atTicks?.includes(input.tick) === false) return []
    return [{ button: input.button, edge: entry.kind === MATCHED_INPUT_KIND.BUTTON ? entry.trigger : BUTTON_EDGE.PRESS }]
  })
}

export function getDirections(entries: readonly MatchedInput[]): TickSpan[] {
  return entries.flatMap((entry) => {
    if (entry.kind === MATCHED_INPUT_KIND.DIRECTION) return [{ startTick: entry.tick, endTick: entry.tick + entry.durationFrames - 1 }]
    if (entry.kind === MATCHED_INPUT_KIND.HOLD && entry.inputKind === MATCHED_INPUT_KIND.DIRECTION) {
      return [{ startTick: entry.startTick, endTick: entry.endTick ?? Number.POSITIVE_INFINITY }]
    }
    return []
  })
}
