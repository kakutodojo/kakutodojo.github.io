import { AXIS_NEUTRAL, INPUT_EDGE_KIND, MATCHED_INPUT_KIND, type CommandDescription, type DirectionDescription, type InputSourceHold } from '@/engine'
import { resolveRaw2DDirection } from '@/engine/implementations/2d/directional-controls'
import { DEFAULT_2D_DIRECTIONAL_INPUT, DIRECTION_STEP_VECTOR, type DirectionStep, type SignFacing } from '@/engine/implementations/2d/directions'
import { getDirectionStep } from '@/engine/implementations/2d/sequence/samples'
import { isDirectionStep } from '@/engine/implementations/2d/sequence/validation'
import { STICK_CONTROL } from '@/engine/implementations/controllers/stick'
import type { TargetAnalysis } from '@/engine/observers/input-analysis'
import { FRAME_MILLISECONDS } from '@/features/controller/frame-clock'
import { beganDuring, type AttemptTimes } from './raw-inputs'
import { measureValues, type ValueStats } from './value-stats'

const LONGEST_RELATED_MS = 100
const LONGEST_BUTTON_DELAY_MS = 250
const FRAME_QUANTIZATION_SLACK = 1

export type ButtonEvents = NonNullable<CommandDescription['stages'][number]['buttons']>
type ButtonGap = { gapMs: number; first: string; second: string }
type DirectionOverlap = {
  controls: readonly [vertical: string, horizontal: string]
  overlapMs: number
}

export type AttemptTiming = {
  buttonGap?: ButtonGap
  buttonDelayMs?: number
  overlaps: readonly DirectionOverlap[]
}

type AttemptTimingOptions = {
  goal: CommandDescription
  attempt: AttemptTimes
  holds: readonly InputSourceHold[]
  facing: SignFacing
  hasCancelledMove: boolean
  analysis?: Pick<TargetAnalysis, 'completed' | 'stage' | 'matched' | 'stageTimings'>
}

function getHeldButtons({ inputs }: InputSourceHold, wanted: readonly string[]): string[] {
  return inputs.flatMap(({ input, inputKind }) => inputKind === INPUT_EDGE_KIND.BUTTON && wanted.includes(input) ? [input] : [])
}

function getControl({ inputs }: InputSourceHold): string | undefined {
  return inputs.find(({ inputKind }) => inputKind === INPUT_EDGE_KIND.CONTROL)?.input
}

type Press = { input: string; startMs: number }

function findButtonGap(presses: readonly Press[], buttonCount: number): (ButtonGap & { startMs: number }) | undefined {
  const chords = presses.map((last, index) => {
    const chord = [last]
    for (const press of presses.slice(0, index).reverse()) {
      if (chord.length === buttonCount || last.startMs - press.startMs > LONGEST_RELATED_MS || chord.some(({ input }) => input === press.input)) break
      chord.unshift(press)
    }
    return chord
  })
  const longest = Math.max(0, ...chords.map((chord) => chord.length))
  const chord = chords.filter(({ length }) => length > 1 && length === longest).at(-1)
  const [first] = chord ?? []
  const last = chord?.at(-1)
  return first && last && { gapMs: last.startMs - first.startMs, first: first.input, second: last.input, startMs: first.startMs }
}

export type MotionSteps = NonNullable<DirectionDescription['steps']>

export function getMotionOptions({ steps, alternatives = [] }: DirectionDescription): MotionSteps[] {
  return steps ? [steps] : alternatives.flatMap((alternative) => getMotionOptions(alternative))
}

// An accepted shortcut can differ from every form that the drill names.
function pickMotion(options: readonly MotionSteps[], entered: readonly DirectionStep[]): MotionSteps {
  const [written = []] = options
  const wasEntered = (motion: MotionSteps) => motion.length === entered.length && motion.every(({ accepts = [] }, index) => accepts.includes(entered[index]!))
  const named = options.find((motion) => wasEntered(motion))
  const isShortcut = !named && entered.length > 0 && written.length > 0 && written.every(({ minHoldFrames }) => minHoldFrames === undefined)
  return named ?? (isShortcut ? entered.map((step) => ({ accepts: [step] })) : written)
}

function getMotionSteps(motion: MotionSteps): DirectionStep[] {
  return motion.flatMap(({ accepts }) => accepts?.[0] !== undefined && isDirectionStep(accepts[0]) ? [accepts[0]] : [])
}

function getEnteredSteps(analysis: AttemptTimingOptions['analysis'], stage: number): DirectionStep[] {
  if (!analysis?.completed) return []
  return analysis.matched.flatMap((entry) => {
    if (entry.stage !== stage) return []
    if (entry.kind === MATCHED_INPUT_KIND.DIRECTION && isDirectionStep(entry.step)) return entry.optional ? [] : [entry.step]
    return entry.kind === MATCHED_INPUT_KIND.HOLD && isDirectionStep(entry.input) ? [entry.input] : []
  })
}

function getFrameEndMs({ frames, inputDelayFrames }: AttemptTimes, tick: number): number | undefined {
  return frames.find((frame) => frame.tick === tick - inputDelayFrames)?.endMs
}

function isLastDirection(step: DirectionStep, last: DirectionStep, endsCharge: boolean): boolean {
  if (!endsCharge) return step === last
  const { x, y } = DIRECTION_STEP_VECTOR[last]
  const actual = DIRECTION_STEP_VECTOR[step]
  return (x === AXIS_NEUTRAL || actual.x === x) && (y === AXIS_NEUTRAL || actual.y === y)
}

// Releasing down can also enter 6 from 3.
function findArrivals(holds: readonly InputSourceHold[], { startMs, closedMs }: AttemptTimes, facing: SignFacing, isWanted: (step: DirectionStep) => boolean): number[] {
  const edges = new Map<number, Map<string, number>>()
  const add = (timeMs: number, control: string, change: number) => {
    const changes = edges.get(timeMs) ?? new Map()
    changes.set(control, (changes.get(control) ?? 0) + change)
    edges.set(timeMs, changes)
  }
  for (const hold of holds) {
    const control = getControl(hold)
    if (control === undefined) continue
    add(Math.max(startMs, hold.startMs), control, 1)
    if (hold.endMs !== undefined && hold.endMs <= closedMs) add(hold.endMs, control, -1)
  }
  const held = new Map<string, number>()
  let wasWanted = false
  return [...edges.keys()].sort((first, second) => first - second).filter((timeMs) => {
    for (const [control, change] of edges.get(timeMs) ?? []) {
      const count = (held.get(control) ?? 0) + change
      if (count > 0) held.set(control, count)
      else held.delete(control)
    }
    const isNow = isWanted(getDirectionStep(resolveRaw2DDirection([...held.keys()], DEFAULT_2D_DIRECTIONAL_INPUT, facing), facing))
    const arrived = isNow && !wasWanted && timeMs > startMs
    wasWanted = isNow
    return arrived
  })
}

function findOverlaps(steps: readonly DirectionStep[], holds: readonly InputSourceHold[], attempt: AttemptTimes, facing: SignFacing): DirectionOverlap[] {
  const diagonals = new Set(steps.slice(0, -1).filter((step) => DIRECTION_STEP_VECTOR[step].x !== AXIS_NEUTRAL && DIRECTION_STEP_VECTOR[step].y !== AXIS_NEUTRAL))
  const getEnd = (hold: InputSourceHold) => Math.min(hold.endMs ?? attempt.closedMs, attempt.closedMs)
  return [...diagonals].flatMap((step) => {
    const { x, y } = DIRECTION_STEP_VECTOR[step]
    const vertical = y > AXIS_NEUTRAL ? STICK_CONTROL.UP : STICK_CONTROL.DOWN
    const horizontal = x * facing > AXIS_NEUTRAL ? STICK_CONTROL.RIGHT : STICK_CONTROL.LEFT
    const horizontalHolds = holds.filter((hold) => getControl(hold) === horizontal)
    return holds.filter((hold) => getControl(hold) === vertical).flatMap((hold) => {
      let overlapMs = -Infinity
      let related: InputSourceHold | undefined
      for (const other of horizontalHolds) {
        const overlap = Math.min(getEnd(hold), getEnd(other)) - Math.max(hold.startMs, other.startMs, attempt.startMs)
        if (overlap <= overlapMs) continue
        overlapMs = overlap
        related = other
      }
      if (!related || overlapMs < -LONGEST_RELATED_MS) return []
      return [{ controls: [vertical, horizontal] as const, overlapMs }]
    })
  })
}

export function countEventButtons(events: ButtonEvents): number {
  return events.reduce((total, { groups: [firstGroup] }) => total + (firstGroup?.length ?? 0), 0)
}

export function getButtonStageIndex({ stages }: CommandDescription): number {
  return stages.map(({ buttons = [] }) => buttons.length > 0).lastIndexOf(true)
}

export function getAttemptTiming({ goal, attempt, holds: allHolds, facing, hasCancelledMove, analysis }: AttemptTimingOptions): AttemptTiming {
  const stageIndex = getButtonStageIndex(goal)
  const stage = goal.stages[stageIndex]
  const wasReached = !analysis || analysis.completed || analysis.stage >= stageIndex
  if (!stage || !wasReached) return { overlaps: [] }
  const events = stage.buttons ?? []
  const wanted = events.flatMap(({ groups }) => groups.flat())
  const buttonCount = countEventButtons(events)
  const closedMs = getFrameEndMs(attempt, attempt.endTick) ?? attempt.closedMs
  const previousEndTick = analysis?.stageTimings[stageIndex - 1]?.endTick
  const startMs = previousEndTick === undefined ? attempt.startMs : getFrameEndMs(attempt, previousEndTick) ?? attempt.startMs
  const window = { ...attempt, startMs, closedMs }
  const holds = allHolds.filter((hold) => hold.startMs <= closedMs && (hold.endMs ?? Infinity) > startMs)
  const presses = holds
    .filter((hold) => beganDuring(hold, window))
    .flatMap((hold) => getHeldButtons(hold, wanted).map((input) => ({ input, startMs: hold.startMs })))
    .sort((first, second) => first.startMs - second.startMs)
  const gap = buttonCount > 1 ? findButtonGap(presses, buttonCount) : undefined
  const buttonGap = gap && { gapMs: gap.gapMs, first: gap.first, second: gap.second }
  const buttonMs = gap?.startMs ?? presses.at(-1)?.startMs
  const entered = getEnteredSteps(analysis, stageIndex)
  const motion = pickMotion(stage.directions ? getMotionOptions(stage.directions) : [], entered)
  const steps = getMotionSteps(motion)
  const last = steps.at(-1)
  if (last === undefined || buttonMs === undefined || hasCancelledMove) return { buttonGap, overlaps: [] }
  const endsCharge = motion.some(({ minHoldFrames }) => minHoldFrames !== undefined)
  const enteredArrivals = findArrivals(holds, window, facing, (step) => step === entered.at(-1))
  const arrivals = enteredArrivals.length > 0 ? enteredArrivals : findArrivals(holds, window, facing, (step) => isLastDirection(step, last, endsCharge))
  const [delay] = arrivals
    .map((timeMs) => buttonMs - timeMs)
    .sort((first, second) => Math.abs(first) - Math.abs(second))
  const motionHolds = holds.filter(({ startMs }) => startMs <= Math.max(buttonMs, buttonMs - (delay ?? 0)))
  return {
    buttonGap,
    buttonDelayMs: delay !== undefined && Math.abs(delay) <= LONGEST_BUTTON_DELAY_MS ? delay : undefined,
    overlaps: findOverlaps(steps, motionHolds, window, facing),
  }
}

export function hasTiming({ buttonGap, buttonDelayMs, overlaps }: AttemptTiming): boolean {
  return buttonGap !== undefined || buttonDelayMs !== undefined || overlaps.length > 0
}

export const BUTTON_GAP_RESULT = {
  SAFE: 'safe',
  LUCKY: 'lucky',
  LATE: 'late',
} as const

type ButtonGapResult = typeof BUTTON_GAP_RESULT[keyof typeof BUTTON_GAP_RESULT]

export function getButtonGapResult(gapMs: number, windowFrames: number): ButtonGapResult {
  const frames = gapMs / FRAME_MILLISECONDS
  if (frames <= windowFrames) return BUTTON_GAP_RESULT.SAFE
  return frames < windowFrames + FRAME_QUANTIZATION_SLACK ? BUTTON_GAP_RESULT.LUCKY : BUTTON_GAP_RESULT.LATE
}

export type TimingStats = {
  buttonGap?: ValueStats & { results: Readonly<Record<ButtonGapResult, number>>; mostlyFirst: string; mostlyFirstCount: number }
  buttonDelay?: ValueStats & { earlyCount: number }
  overlaps: readonly (ValueStats & Pick<DirectionOverlap, 'controls'> & { missedCount: number })[]
}

export function isOverlap(overlapMs: number): boolean {
  return overlapMs > 0
}

function countNegative(lengths: readonly number[]): number {
  return lengths.filter((length) => length < 0).length
}

export function getTimingStats(timings: readonly AttemptTiming[], windowFrames: number): TimingStats {
  const gaps = timings.flatMap(({ buttonGap }) => buttonGap ?? [])
  const delays = timings.flatMap(({ buttonDelayMs }) => buttonDelayMs ?? [])
  const overlaps = timings.flatMap((timing) => timing.overlaps)
  const countResults = (result: ButtonGapResult) => gaps.filter(({ gapMs }) => getButtonGapResult(gapMs, windowFrames) === result).length
  const firstCounts = new Map<string, number>()
  for (const { first } of gaps) firstCounts.set(first, (firstCounts.get(first) ?? 0) + 1)
  const [mostlyFirst, mostlyFirstCount = 0] = [...firstCounts].sort((first, second) => second[1] - first[1])[0] ?? []
  const pairs = [...new Set(overlaps.map(({ controls }) => controls.join()))]
  return {
    buttonGap: mostlyFirst === undefined ? undefined : {
      ...measureValues(gaps.map(({ gapMs }) => gapMs)),
      results: {
        [BUTTON_GAP_RESULT.SAFE]: countResults(BUTTON_GAP_RESULT.SAFE),
        [BUTTON_GAP_RESULT.LUCKY]: countResults(BUTTON_GAP_RESULT.LUCKY),
        [BUTTON_GAP_RESULT.LATE]: countResults(BUTTON_GAP_RESULT.LATE),
      },
      mostlyFirst,
      mostlyFirstCount,
    },
    buttonDelay: delays.length > 0 ? { ...measureValues(delays), earlyCount: countNegative(delays) } : undefined,
    overlaps: pairs.flatMap((pair) => {
      const group = overlaps.filter(({ controls }) => controls.join() === pair)
      const [first] = group
      const lengths = group.map(({ overlapMs }) => overlapMs)
      return first ? [{ controls: first.controls, ...measureValues(lengths), missedCount: lengths.filter((length) => !isOverlap(length)).length }] : []
    }),
  }
}
