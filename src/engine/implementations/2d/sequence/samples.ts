import {
  AXIS_NEGATIVE,
  AXIS_NEUTRAL,
  AXIS_POSITIVE,
  type Direction,
  type InputHistorySample,
  type PlayerState,
} from '@/engine'
import {
  DIRECTION_AXIS,
  DIRECTION_STEP,
  DIRECTION_STEP_VECTOR,
  type DirectionStep,
  type SignFacing,
} from '../directions'
import { DIRECTION_REGION, type DirectionRegion } from './command'

const { HORIZONTAL, VERTICAL } = DIRECTION_AXIS

type AxisSign = typeof AXIS_NEGATIVE | typeof AXIS_POSITIVE
type HeldInput = { direction: Direction; held: readonly string[] }
type HoldContext = { player: PlayerState<SignFacing>; attemptStartTick?: number }
type HoldSource = {
  isHeld(input: HeldInput): boolean
  recordedStartTick: number | undefined
}

export const RELATIVE_STEP_RING: readonly DirectionStep[] = [
  DIRECTION_STEP.FORWARD,
  DIRECTION_STEP.DOWN_FORWARD,
  DIRECTION_STEP.DOWN,
  DIRECTION_STEP.DOWN_BACK,
  DIRECTION_STEP.BACK,
  DIRECTION_STEP.UP_BACK,
  DIRECTION_STEP.UP,
  DIRECTION_STEP.UP_FORWARD,
]
export const HALF_RING = 4

const REGION_VECTOR: Readonly<Record<DirectionRegion, { axis: typeof HORIZONTAL | typeof VERTICAL; sign: AxisSign }>> = {
  [DIRECTION_REGION.BACK]: { axis: HORIZONTAL, sign: AXIS_NEGATIVE },
  [DIRECTION_REGION.FORWARD]: { axis: HORIZONTAL, sign: AXIS_POSITIVE },
  [DIRECTION_REGION.DOWN]: { axis: VERTICAL, sign: AXIS_NEGATIVE },
  [DIRECTION_REGION.UP]: { axis: VERTICAL, sign: AXIS_POSITIVE },
}

const AXIS_VALUE_COUNT = [AXIS_NEGATIVE, AXIS_NEUTRAL, AXIS_POSITIVE].length

function getVectorIndex(x: number, y: number): number {
  return (y - AXIS_NEGATIVE) * AXIS_VALUE_COUNT + x - AXIS_NEGATIVE
}

const STEPS_BY_VECTOR_INDEX: DirectionStep[] = []
for (const step of Object.values(DIRECTION_STEP)) {
  const { x, y } = DIRECTION_STEP_VECTOR[step]
  STEPS_BY_VECTOR_INDEX[getVectorIndex(x, y)] = step
}

function getRelativeCoordinates(direction: Direction, facing: SignFacing) {
  const horizontal = direction[HORIZONTAL] ?? AXIS_NEUTRAL
  const vertical = direction[VERTICAL] ?? AXIS_NEUTRAL
  return { [HORIZONTAL]: horizontal * facing, [VERTICAL]: vertical }
}

export function getDirectionStep(direction: Direction, facing: SignFacing): DirectionStep {
  const horizontal = direction[HORIZONTAL] ?? AXIS_NEUTRAL
  const vertical = direction[VERTICAL] ?? AXIS_NEUTRAL
  return STEPS_BY_VECTOR_INDEX[getVectorIndex(horizontal * facing, vertical)] ?? DIRECTION_STEP.NEUTRAL
}

export function isDiagonalStep(step: DirectionStep): boolean {
  const { x, y } = DIRECTION_STEP_VECTOR[step]
  return x !== AXIS_NEUTRAL && y !== AXIS_NEUTRAL
}

export function isStepInRegion(step: DirectionStep, region: DirectionRegion): boolean {
  const { axis, sign } = REGION_VECTOR[region]
  const { x, y } = DIRECTION_STEP_VECTOR[step]
  return (axis === HORIZONTAL ? x : y) === sign
}

export function matchesStepAcceptance(
  direction: Direction,
  facing: SignFacing,
  accepts: DirectionStep[] | DirectionRegion,
): boolean {
  if (typeof accepts !== 'string') return accepts.includes(getDirectionStep(direction, facing))
  const { axis, sign } = REGION_VECTOR[accepts]
  return getRelativeCoordinates(direction, facing)[axis] === sign
}

function getRegionAxisSign(region: DirectionRegion, facing: SignFacing): AxisSign {
  const { axis, sign } = REGION_VECTOR[region]
  if (axis === VERTICAL) return sign
  return sign * facing === AXIS_NEGATIVE ? AXIS_NEGATIVE : AXIS_POSITIVE
}

export function findSampleIndex(samples: readonly InputHistorySample<SignFacing>[], tick: number): number {
  const expectedIndex = tick - (samples[0]?.tick ?? tick)
  return samples[expectedIndex]?.tick === tick ? expectedIndex : samples.findIndex((sample) => sample.tick === tick)
}

export function findPreviousSample(
  allSamples: readonly InputHistorySample<SignFacing>[],
  tick: number,
): InputHistorySample<SignFacing> | undefined {
  const index = findSampleIndex(allSamples, tick)
  const previous = index > 0 ? allSamples[index - 1] : undefined
  return previous?.tick === tick - 1 ? previous : undefined
}

// A release and re-press between samples count as one continuous hold.
export function isPressEdge(
  allSamples: readonly InputHistorySample<SignFacing>[],
  sample: InputHistorySample<SignFacing>,
  button: string,
): boolean {
  return sample.pressed.includes(button) && findPreviousSample(allSamples, sample.tick)?.held.includes(button) !== true
}

export function isReleaseEdge(sample: InputHistorySample<SignFacing>, button: string): boolean {
  return sample.released.includes(button) && !sample.held.includes(button)
}

function axisHoldSource(player: PlayerState<SignFacing>, axisId: string, sign: AxisSign): HoldSource {
  return {
    isHeld: (input) => (input.direction[axisId] ?? AXIS_NEUTRAL) === sign,
    recordedStartTick: player.axisHoldStartTicks[axisId],
  }
}

function currentHoldStartTick(
  source: HoldSource,
  sampleAtTick: InputHistorySample<SignFacing>,
  atTick: number,
  allSamples: readonly InputHistorySample<SignFacing>[],
): number | undefined {
  const latest = allSamples.at(-1)
  if (!latest || !source.isHeld(latest) || !source.isHeld(sampleAtTick)) return undefined
  const holdStart = source.recordedStartTick
  return holdStart === undefined || holdStart > atTick ? undefined : holdStart
}

function findContiguousInputRunStart(
  player: PlayerState<SignFacing>,
  atTick: number,
  predicate: (run: PlayerState<SignFacing>['inputRuns'][number]) => boolean,
): number | undefined {
  let cursorEnd = atTick
  let earliest: number | undefined
  for (let index = player.inputRuns.length - 1; index >= 0; index -= 1) {
    const run = player.inputRuns[index]
    if (!run) continue
    const runEnd = run.startTick + run.frames - 1
    if (runEnd < cursorEnd || run.startTick > cursorEnd) continue
    if (!predicate(run)) break
    earliest = run.startTick
    cursorEnd = run.startTick - 1
  }
  return earliest
}

function findRecordedHoldStartTick(
  player: PlayerState<SignFacing>,
  allSamples: readonly InputHistorySample<SignFacing>[],
  runStartIndex: number,
  atTick: number,
  getSource: (runStart: InputHistorySample<SignFacing>) => HoldSource,
): number {
  const runStart = allSamples[runStartIndex]
  if (!runStart) return atTick
  // Holds at the history boundary may predate it.
  if (runStartIndex > 0) return runStart.tick
  const source = getSource(runStart)
  const recordedStart = currentHoldStartTick(source, runStart, runStart.tick, allSamples)
  return recordedStart ?? findContiguousInputRunStart(player, runStart.tick, source.isHeld) ?? runStart.tick
}

// Pre-held input counts from attempt start.
function findHoldStartTick(
  { player, attemptStartTick }: HoldContext,
  allSamples: readonly InputHistorySample<SignFacing>[],
  runStartIndex: number,
  atTick: number,
  getSource: (runStart: InputHistorySample<SignFacing>) => HoldSource,
): number {
  const startTick = findRecordedHoldStartTick(player, allSamples, runStartIndex, atTick, getSource)
  return attemptStartTick === undefined ? startTick : Math.max(startTick, attemptStartTick)
}

export function findDirectionHoldStartTick(
  context: HoldContext,
  allSamples: readonly InputHistorySample<SignFacing>[],
  accepts: DirectionStep[] | DirectionRegion,
  runStartIndex: number,
  atTick: number,
): number {
  return findHoldStartTick(context, allSamples, runStartIndex, atTick, ({ facing }) => (
    typeof accepts === 'string'
      ? axisHoldSource(context.player, REGION_VECTOR[accepts].axis, getRegionAxisSign(accepts, facing))
      : { isHeld: (input) => matchesStepAcceptance(input.direction, facing, accepts), recordedStartTick: undefined }
  ))
}

export function findButtonHoldStartTick(
  context: HoldContext,
  allSamples: readonly InputHistorySample<SignFacing>[],
  button: string,
  runStartIndex: number,
  atTick: number,
): number {
  return findHoldStartTick(context, allSamples, runStartIndex, atTick, () => (
    { isHeld: (input) => input.held.includes(button), recordedStartTick: context.player.buttonHoldStartTicks[button] }
  ))
}

export function getContiguousRunEndIndex(
  samples: readonly InputHistorySample<SignFacing>[],
  startIndex: number,
  predicate: (sample: InputHistorySample<SignFacing>) => boolean,
): number {
  let endIndex = startIndex
  let previousTick = samples[startIndex]?.tick
  for (let index = startIndex + 1; index < samples.length; index += 1) {
    const sample = samples[index]
    if (!sample || !predicate(sample)) break
    if (previousTick !== undefined && sample.tick !== previousTick + 1) break
    endIndex = index
    previousTick = sample.tick
  }
  return endIndex
}

export function getContiguousRunStartIndex(
  allSamples: readonly InputHistorySample<SignFacing>[],
  sampleIndex: number,
  predicate: (sample: InputHistorySample<SignFacing>) => boolean,
): number {
  let startIndex = sampleIndex
  let nextTick = allSamples[sampleIndex]?.tick
  for (let index = sampleIndex - 1; index >= 0; index -= 1) {
    const sample = allSamples[index]
    if (!sample || !predicate(sample)) break
    if (nextTick !== undefined && sample.tick !== nextTick - 1) break
    startIndex = index
    nextTick = sample.tick
  }
  return startIndex
}

export function getRelativeStepIndex(step: DirectionStep): number | undefined {
  if (step === DIRECTION_STEP.NEUTRAL) return undefined
  const index = RELATIVE_STEP_RING.indexOf(step)
  return index < 0 ? undefined : index
}
