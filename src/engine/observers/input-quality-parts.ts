import { BUTTON_EDGE, INPUT_EDGE_KIND, MATCHED_INPUT_KIND, type ButtonEdge, type MatchedInput } from '@/engine'
import { DEFAULT_GRADER, gradeOffset, NO_GRADER, ONLY_LONG_GRADER, ONLY_SHORT_GRADER, type GradedOffset, type Grader } from './graders'
import { toTickSpan, type StageGrading, type StageTiming, type TickSpan } from './input-analysis'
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
  span: TickSpan
} & GradedOffset

type HeldDirection = { step: string; startTick: number; endTick: number; isHold: boolean; isFresh: boolean; isOptional?: boolean }

export type StageInputs = {
  directions: HeldDirection[]
  buttons: { button: string; tick: number; change: ButtonEdge }[]
}

export function getStageInputs(matched: readonly MatchedInput[], stage: number): StageInputs {
  const inputs: StageInputs = { directions: [], buttons: [] }
  for (const entry of matched) {
    if (entry.stage !== stage) continue
    if (entry.kind === MATCHED_INPUT_KIND.DIRECTION) {
      inputs.directions.push({ step: entry.step, startTick: entry.tick, endTick: entry.tick + entry.durationFrames - 1, isHold: false, isFresh: entry.fresh === true, isOptional: entry.optional })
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

export function getRequiredDirections({ directions }: StageInputs): HeldDirection[] {
  return directions.filter(({ isOptional }) => !isOptional)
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

type Grading = Pick<StageGrading, 'lengths' | 'motion'> | undefined

function getOpenHoldEntries(allInputs: StageInputs, open: HeldDirection): HeldDirection[] {
  const required = getRequiredDirections(allInputs)
  const index = required.findIndex(({ startTick }) => startTick === open.startTick)
  const nextTick = index >= 0 ? required[index + 1]?.startTick : undefined
  return allInputs.directions.filter(({ step, startTick }) => (
    step === open.step && startTick >= open.startTick && (nextTick === undefined || startTick < nextTick)
  ))
}

function getOpenHoldEnd(allInputs: StageInputs, open: HeldDirection, nextTick: number | undefined): number {
  const last = getOpenHoldEntries(allInputs, open).at(-1) ?? open
  return nextTick === undefined ? last.endTick : Math.min(last.endTick, nextTick - 1)
}

function findOpenHold({ directions }: StageInputs, grading: Grading): HeldDirection | undefined {
  const openTicks = (grading?.lengths ?? []).filter(({ grader }) => grader === NO_GRADER).map(({ tick }) => tick)
  return directions.find(({ startTick }) => openTicks.includes(startTick))
}

export type OpenHold = { step: string; frames: number; isGraded: boolean }

export function getOpenHold(inputs: StageInputs, grading: Grading): OpenHold | undefined {
  const open = findOpenHold(inputs, grading)
  if (!open) return undefined
  const required = getRequiredDirections(inputs)
  const index = required.findIndex(({ startTick }) => startTick === open.startTick)
  const nextTick = index >= 0 ? required[index + 1]?.startTick : undefined
  const entries = getOpenHoldEntries(inputs, open)
  const frames = entries.reduce((total, entry) => (
    total + (nextTick === undefined ? entry.endTick : Math.min(entry.endTick, nextTick - 1)) - entry.startTick + 1
  ), 0)
  return { step: open.step, frames, isGraded: grading?.motion !== undefined }
}

function getButtonOffset(tick: number, { directions }: StageInputs): number | undefined {
  const last = directions.at(-1)
  if (!last) return undefined
  if (last.isHold) return tick - last.endTick
  // A lone direction only has to be held at the press.
  if (directions.length === 1) return tick > last.endTick ? tick - last.endTick : Math.min(0, tick - last.startTick)
  return tick - last.startTick
}

export function getChordSpan(buttons: readonly { tick: number }[]): TickSpan | undefined {
  if (buttons.length < MIN_CHORD_BUTTONS) return undefined
  const ticks = buttons.map(({ tick }) => tick)
  return { startTick: Math.min(...ticks), endTick: Math.max(...ticks) }
}

function gradePart(part: InputPart['part'], inputs: readonly string[], offsetFrames: number, span: TickSpan, grader: Grader = DEFAULT_GRADER): InputPart {
  return { part, inputs, span, ...gradeOffset(offsetFrames, grader) }
}

function gradeTap(first: TickSpan, second: TickSpan, step: string, offsetFrames: number, isHoldWorse: boolean): InputPart {
  return offsetFrames > 0 && isHoldWorse
    ? gradePart(INPUT_PART.HOLD, [step], offsetFrames, { startTick: first.startTick, endTick: first.endTick })
    : gradePart(INPUT_PART.REPEATED_TAP, [step], offsetFrames, toTickSpan(second.startTick))
}

function getLoneDirection({ directions, buttons }: StageInputs): HeldDirection | undefined {
  return directions.length === 1 && buttons.length === 0 ? directions[0] : undefined
}

function measureRepeatedTap(inputs: StageInputs, previous: StageInputs): InputPart | undefined {
  const [first, second] = [getLoneDirection(previous), getLoneDirection(inputs)]
  if (!first || !second || first.step !== second.step || second.startTick <= first.endTick) return undefined
  const offsetFrames = second.startTick - first.endTick - REPEATED_TAP_FRAMES
  return gradePart(INPUT_PART.REPEATED_TAP, [first.step], offsetFrames, toTickSpan(second.startTick))
}

// The open hold absorbs any spare turn frames.
function measureTurn(allInputs: StageInputs, required: readonly HeldDirection[], grading: Grading): InputPart[] {
  const [first, second] = required
  const last = required.at(-1)
  const open = findOpenHold(allInputs, grading)
  if (!grading?.motion || !first || !second || !last || !open) return []
  const { perfect, grader } = grading.motion
  const turnFrames = last.startTick - Math.min(first.endTick, second.startTick - 1)
  const openIndex = required.findIndex(({ startTick }) => startTick === open.startTick)
  const nextTick = openIndex >= 0 ? required[openIndex + 1]?.startTick : undefined
  const endTick = getOpenHoldEnd(allInputs, open, nextTick)
  return [gradePart(INPUT_PART.HOLD, [open.step], turnFrames - perfect, { startTick: open.startTick, endTick }, grader)]
}

function measureMotion(allInputs: StageInputs, previous: StageInputs | undefined, grading: Grading): InputPart[] {
  const { buttons } = allInputs
  const directions = getRequiredDirections(allInputs)
  const inputs = { directions, buttons }
  const parts: InputPart[] = directions.slice(1).flatMap((next, index) => {
    const direction = directions[index]!
    const nextTick = next.startTick
    const length = grading?.lengths.find(({ tick }) => tick === direction.startTick)
    const ignoresHold = direction.isHold || length !== undefined || index === 0
    const holdEnd = length?.grader === NO_GRADER
      ? getOpenHoldEnd(allInputs, direction, nextTick)
      : Math.min(direction.endTick, nextTick - 1)
    const transitionFrames = MIN_DIRECTION_STEP_FRAMES + getBreakFrames(next)
    const idealTick = (ignoresHold ? holdEnd : direction.startTick) + transitionFrames
    const offsetFrames = nextTick - idealTick
    const holdSpan = { startTick: direction.startTick, endTick: holdEnd }
    if (next.step === direction.step && next.isFresh) {
      const holdExtra = ignoresHold ? 0 : holdEnd - direction.startTick
      const gapExtra = nextTick - (holdEnd + transitionFrames)
      return [gradeTap(holdSpan, next, direction.step, offsetFrames, holdExtra > gapExtra)]
    }
    const transition = gradePart(INPUT_PART.DIRECTION, [direction.step, next.step], offsetFrames, toTickSpan(nextTick))
    if (!length || length.grader === NO_GRADER) return [transition]
    const { perfect = MIN_DIRECTION_STEP_FRAMES, grader } = length
    return [gradePart(INPUT_PART.HOLD, [direction.step], holdEnd - direction.startTick + 1 - perfect, holdSpan, grader), transition]
  })
  const repeatedTap = previous && measureRepeatedTap(inputs, previous)
  if (repeatedTap) parts.push(repeatedTap)
  for (const { button, tick } of buttons) {
    const offsetFrames = getButtonOffset(tick, inputs)
    if (offsetFrames !== undefined) parts.push(gradePart(INPUT_PART.BUTTON, [button], offsetFrames, toTickSpan(tick)))
  }
  return [...parts, ...measureTurn(allInputs, directions, grading)]
}

export function measureStage(
  inputs: StageInputs,
  previous: StageInputs | undefined,
  timing: StageTiming | undefined,
  grading: Grading,
): InputPart[] {
  const buttons = inputs.buttons.map(({ button }) => button)
  const cancelledMove = timing?.cancelledMove
  const parts: InputPart[] = cancelledMove
    ? [gradePart(INPUT_PART.CANCELLED_MOVE, buttons, cancelledMove.frames - cancelledMove.minFrames, toTickSpan(timing.inputTick))]
    : measureMotion(inputs, previous, grading)
  const chordSpan = getChordSpan(inputs.buttons)
  if (chordSpan) parts.push(gradePart(INPUT_PART.CHORD, buttons, chordSpan.endTick - chordSpan.startTick, chordSpan))
  for (const { input, inputKind, heldFrames, minFrames, maxFrames, span } of timing?.holds ?? []) {
    if (minFrames === undefined) continue
    const isCharge = inputKind === MATCHED_INPUT_KIND.DIRECTION && maxFrames === undefined
    parts.push(gradePart(INPUT_PART.HOLD, [input], heldFrames - minFrames, span, isCharge ? ONLY_SHORT_GRADER : DEFAULT_GRADER))
  }
  if (timing?.gapFromPrevious !== undefined && timing.idealGapFromPrevious !== undefined) {
    // Shorter forms can beat the ideal gap.
    parts.push(gradePart(INPUT_PART.STAGE_GAP, [], timing.gapFromPrevious - timing.idealGapFromPrevious, toTickSpan(timing.inputTick), ONLY_LONG_GRADER))
  }
  return parts
}
