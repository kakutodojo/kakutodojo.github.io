import { BUTTON_EDGE, INPUT_EDGE_KIND, MATCHED_INPUT_KIND, type ButtonEdge, type MatchedInput } from '@/engine'
import { toTickSpan, type StageTiming, type TickSpan } from './input-analysis'
import type { InputMoment } from './input-real-time'

const MIN_DIRECTION_STEP_FRAMES = 1
const FRESH_DIRECTION_BREAK_FRAMES = 1
const REPEATED_TAP_FRAMES = FRESH_DIRECTION_BREAK_FRAMES + MIN_DIRECTION_STEP_FRAMES

export const MIN_CHORD_BUTTONS = 2

export const INPUT_PART = {
  DIRECTION: 'direction',
  REPEATED_TAP: 'repeated-tap',
  BUTTON: 'button',
  CHORD: 'chord',
  HOLD: 'hold',
  STAGE_GAP: 'stage-gap',
  CANCELLED_MOVE: 'cancelled-move',
} as const

export type InputPart = {
  part: typeof INPUT_PART[keyof typeof INPUT_PART]
  inputs: readonly string[]
  // Positive is late or long. Negative is early or short.
  offsetFrames: number
  span: TickSpan
}

type HeldDirection = { step: string; startTick: number; endTick: number; isHold: boolean; isFresh: boolean }

export type StageInputs = {
  directions: HeldDirection[]
  buttons: { button: string; tick: number; change: ButtonEdge }[]
}

export function getStageInputs(matched: readonly MatchedInput[], stage: number): StageInputs {
  const inputs: StageInputs = { directions: [], buttons: [] }
  for (const entry of matched) {
    if (entry.stage !== stage) continue
    if (entry.kind === MATCHED_INPUT_KIND.DIRECTION) {
      inputs.directions.push({ step: entry.step, startTick: entry.tick, endTick: entry.tick + entry.durationFrames - 1, isHold: false, isFresh: entry.fresh === true })
    } else if (entry.kind === MATCHED_INPUT_KIND.BUTTON) {
      inputs.buttons.push({ button: entry.button, tick: entry.tick, change: entry.trigger })
    } else if (entry.inputKind === MATCHED_INPUT_KIND.BUTTON) {
      inputs.buttons.push({ button: entry.input, tick: entry.startTick, change: BUTTON_EDGE.PRESS })
    } else {
      inputs.directions.push({ step: entry.input, startTick: entry.startTick, endTick: entry.endTick ?? entry.startTick + entry.heldFrames - 1, isHold: true, isFresh: false })
    }
  }
  return inputs
}

// Speed ignores time resting on the first direction.
export function getMotionStartTick({ directions, buttons }: StageInputs, inputTick = Number.POSITIVE_INFINITY): number | undefined {
  const [first, second] = directions
  if (!first) return buttons.length > 0 ? Math.min(...buttons.map(({ tick }) => tick)) : undefined
  const nextTick = second ? second.startTick - 1 : Math.min(first.endTick, ...buttons.map(({ tick }) => tick))
  return Math.max(first.startTick, Math.min(first.endTick, nextTick, inputTick))
}

export function getInputMoment({ directions, buttons }: StageInputs, tick: number | undefined): InputMoment | undefined {
  if (tick === undefined) return undefined
  return {
    tick,
    inputs: [
      ...directions.filter(({ startTick }) => startTick === tick)
        .map(({ step }) => ({ input: step, inputKind: INPUT_EDGE_KIND.CONTROL, change: BUTTON_EDGE.PRESS })),
      ...buttons.filter((button) => button.tick === tick)
        .map(({ button, change }) => ({ input: button, inputKind: INPUT_EDGE_KIND.BUTTON, change })),
    ],
  }
}

export function getBreakFrames(direction: HeldDirection | undefined): number {
  return direction?.isFresh ? FRESH_DIRECTION_BREAK_FRAMES : 0
}

export function getFirstHold({ directions }: StageInputs): { step: string; frames: number } | undefined {
  const [first, second] = directions
  if (!first || !second || first.isHold) return undefined
  const frames = Math.min(first.endTick, second.startTick - 1) - first.startTick + 1
  return frames > 1 ? { step: first.step, frames } : undefined
}

function getButtonOffset(tick: number, { directions }: StageInputs): number | undefined {
  const last = directions.at(-1)
  if (!last) return undefined
  if (last.isHold) return tick - last.endTick
  // A lone direction only has to be held at the press.
  if (directions.length === 1) return tick > last.endTick ? tick - last.endTick : Math.min(0, tick - last.startTick)
  return tick - last.startTick
}

function getChordSpan({ buttons }: StageInputs): TickSpan | undefined {
  if (buttons.length < MIN_CHORD_BUTTONS) return undefined
  const ticks = buttons.map(({ tick }) => tick)
  return { startTick: Math.min(...ticks), endTick: Math.max(...ticks) }
}

function gradeTap(first: TickSpan, second: TickSpan, step: string, offsetFrames: number, isHoldWorse: boolean): InputPart {
  return offsetFrames > 0 && isHoldWorse
    ? { part: INPUT_PART.HOLD, inputs: [step], offsetFrames, span: { startTick: first.startTick, endTick: first.endTick } }
    : { part: INPUT_PART.REPEATED_TAP, inputs: [step], offsetFrames, span: toTickSpan(second.startTick) }
}

function getLoneDirection({ directions, buttons }: StageInputs): HeldDirection | undefined {
  return directions.length === 1 && buttons.length === 0 ? directions[0] : undefined
}

function measureRepeatedTap(inputs: StageInputs, previous: StageInputs, gradeFirstHold: boolean): InputPart | undefined {
  const [first, second] = [getLoneDirection(previous), getLoneDirection(inputs)]
  if (!first || !second || first.step !== second.step || second.startTick <= first.endTick) return undefined
  const fromTick = gradeFirstHold ? first.startTick : first.endTick
  const offsetFrames = second.startTick - fromTick - REPEATED_TAP_FRAMES
  const holdExtra = gradeFirstHold ? first.endTick - first.startTick : 0
  const gapExtra = second.startTick - first.endTick - REPEATED_TAP_FRAMES
  return gradeTap(first, second, first.step, offsetFrames, holdExtra > gapExtra)
}

function measureMotion(inputs: StageInputs, previous: StageInputs | undefined, gradeFirstHold: boolean): InputPart[] {
  const { directions, buttons } = inputs
  const parts: InputPart[] = directions.slice(1).map((next, index) => {
    const direction = directions[index]!
    const nextTick = next.startTick
    const ignoresHold = direction.isHold || (index === 0 && !gradeFirstHold)
    const holdEnd = Math.min(direction.endTick, nextTick - 1)
    const transitionFrames = MIN_DIRECTION_STEP_FRAMES + getBreakFrames(next)
    const idealTick = (ignoresHold ? holdEnd : direction.startTick) + transitionFrames
    const offsetFrames = nextTick - idealTick
    if (next.step === direction.step && next.isFresh) {
      const holdExtra = ignoresHold ? 0 : holdEnd - direction.startTick
      const gapExtra = nextTick - (holdEnd + transitionFrames)
      return gradeTap({ startTick: direction.startTick, endTick: holdEnd }, next, direction.step, offsetFrames, holdExtra > gapExtra)
    }
    return { part: INPUT_PART.DIRECTION, inputs: [direction.step, next.step], offsetFrames, span: toTickSpan(nextTick) }
  })
  const repeatedTap = previous && measureRepeatedTap(inputs, previous, gradeFirstHold)
  if (repeatedTap) parts.push(repeatedTap)
  for (const { button, tick } of buttons) {
    const offsetFrames = getButtonOffset(tick, inputs)
    if (offsetFrames !== undefined) parts.push({ part: INPUT_PART.BUTTON, inputs: [button], offsetFrames, span: toTickSpan(tick) })
  }
  return parts
}

export function measureStage(
  inputs: StageInputs,
  previous: StageInputs | undefined,
  timing: StageTiming | undefined,
  gradeFirstHold: boolean,
): InputPart[] {
  const buttons = inputs.buttons.map(({ button }) => button)
  const cancelledMove = timing?.cancelledMove
  const parts: InputPart[] = cancelledMove
    ? [{ part: INPUT_PART.CANCELLED_MOVE, inputs: buttons, offsetFrames: cancelledMove.frames - cancelledMove.minFrames, span: toTickSpan(timing.inputTick) }]
    : measureMotion(inputs, previous, gradeFirstHold)
  const chordSpan = getChordSpan(inputs)
  if (chordSpan) parts.push({ part: INPUT_PART.CHORD, inputs: buttons, offsetFrames: chordSpan.endTick - chordSpan.startTick, span: chordSpan })
  for (const { input, heldFrames, minFrames, span } of timing?.holds ?? []) {
    if (minFrames !== undefined) parts.push({ part: INPUT_PART.HOLD, inputs: [input], offsetFrames: heldFrames - minFrames, span })
  }
  if (timing?.gapFromPrevious !== undefined && timing.idealGapFromPrevious !== undefined) {
    // Shorter forms can beat the ideal gap.
    const offsetFrames = Math.max(0, timing.gapFromPrevious - timing.idealGapFromPrevious)
    parts.push({ part: INPUT_PART.STAGE_GAP, inputs: [], offsetFrames, span: toTickSpan(timing.inputTick) })
  }
  return parts
}
