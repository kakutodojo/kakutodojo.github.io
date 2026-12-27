import { BUTTON_EDGE, MATCHED_INPUT_KIND, type MatchedInput } from './types'

type ButtonInput = { button: string; tick: number }

// Any button edge, or the start of a button hold.
export function getButtonInput(entry: MatchedInput): ButtonInput | undefined {
  if (entry.kind === MATCHED_INPUT_KIND.BUTTON) return { button: entry.button, tick: entry.tick }
  if (entry.kind === MATCHED_INPUT_KIND.HOLD && entry.inputKind === MATCHED_INPUT_KIND.BUTTON) {
    return { button: entry.input, tick: entry.startTick }
  }
  return undefined
}

function isRelease(entry: MatchedInput): boolean {
  return entry.kind === MATCHED_INPUT_KIND.BUTTON && entry.trigger === BUTTON_EDGE.RELEASE
}

export function getMatchedInputName(entry: MatchedInput): string {
  if (entry.kind === MATCHED_INPUT_KIND.BUTTON) return entry.button
  return entry.kind === MATCHED_INPUT_KIND.DIRECTION ? entry.step : entry.input
}

export function getPresses(entries: readonly MatchedInput[]): ButtonInput[] {
  return entries.flatMap((entry) => isRelease(entry) ? [] : getButtonInput(entry) ?? [])
}

export function includesPress(presses: readonly ButtonInput[], press: ButtonInput): boolean {
  return presses.some(({ button, tick }) => button === press.button && tick === press.tick)
}
