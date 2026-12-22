import { MATCHED_INPUT_KIND, type MatchedInput } from '@/engine'

type HoldEntry = Extract<MatchedInput, { kind: typeof MATCHED_INPUT_KIND.HOLD }>

export type HoldRule = {
  input: string
  minFrames?: number
  maxFrames?: number
  hold: HoldEntry
}

export function makeHoldEntry(
  stage: number,
  inputKind: HoldEntry['inputKind'],
  input: string,
  startTick: number,
  endTick: number | undefined,
  heldFrames: number,
): HoldEntry {
  return {
    kind: MATCHED_INPUT_KIND.HOLD,
    stage,
    inputKind,
    input,
    startTick,
    endTick,
    heldFrames,
  }
}

export function makeHoldRule(hold: HoldEntry, minFrames: number | undefined, maxFrames: number | undefined): HoldRule {
  return { input: hold.input, minFrames, maxFrames, hold }
}
