import { AXIS_NEGATIVE, AXIS_POSITIVE, isIntegerAtLeast } from '@/engine'
import type { SignFacing } from '@/engine/implementations/2d/directions'
import { DEFAULT_REPS, DEFAULT_TIMEOUT_FRAMES, MIN_REPS, PASSING_SCORE } from '@/engine/implementations/game-modes/input-exercise-goal'
import { DEFAULT_FRAMES_PER_SECOND, PLAYER_SIDE } from '@/features/training/constants'
import type { InputExercise, PlayerSide } from '@/features/training/types'
import { getDefaultDrillViews, isDrillView, type DrillView } from './drill-views'

export const DRILL_SIDE = { P1: 'p1', P2: 'p2' } as const
export type DrillSide = typeof DRILL_SIDE[keyof typeof DRILL_SIDE]

export const DRILL_SIDES: Readonly<Record<DrillSide, { player: PlayerSide; facing: SignFacing; other: DrillSide }>> = {
  [DRILL_SIDE.P1]: { player: PLAYER_SIDE.playerOne, facing: AXIS_POSITIVE, other: DRILL_SIDE.P2 },
  [DRILL_SIDE.P2]: { player: PLAYER_SIDE.playerTwo, facing: AXIS_NEGATIVE, other: DRILL_SIDE.P1 },
}

export const MAX_REPS = 999
export const MIN_DELAY_FRAMES = 0
export const MAX_DELAY_FRAMES = 60
export const TIMEOUT_SECONDS = { MIN: 0.5, MAX: 60, DEFAULT: DEFAULT_TIMEOUT_FRAMES / DEFAULT_FRAMES_PER_SECOND } as const
export const PAUSE_SECONDS = { MIN: 0.5, MAX: 30, DEFAULT: 2 } as const
const RANDOM_PAUSE_SECONDS = { DEFAULT_MIN: 1, DEFAULT_MAX: 4, DEFAULT_SPAN: 1 } as const
export const SECONDS_STEP = 0.1
const STEPS_PER_SECOND = 1 / SECONDS_STEP

export type PauseSecondsRange = {
  min: number
  max: number
}

export type DrillSearch = {
  scheme?: string
  returnDrill?: string
  returnToOptions?: boolean
  reps?: number
  side?: DrillSide
  delay?: number
  timeout?: number
  pause?: number
  pauseMax?: number
  minScore?: number
  inputs?: readonly string[]
  buttons?: readonly string[]
  views?: readonly DrillView[]
}

type PauseSearch = Pick<DrillSearch, 'pause' | 'pauseMax'>

export type DrillSettings = {
  side?: DrillSide
  inputDelayFrames?: number
}

export type DrillOptions = {
  side: DrillSide
  reps: number
  inputDelayFrames: number
  timeoutSeconds: number
  pauseSeconds: PauseSecondsRange
  minScore: number
  inputs?: readonly string[]
  buttons?: readonly string[]
  views: readonly DrillView[]
}

export function isFixedPause({ min, max }: PauseSecondsRange): boolean {
  return min === max
}

function roundSeconds(value: number): number {
  return Math.round(value * STEPS_PER_SECOND) / STEPS_PER_SECOND
}

export function getInitialRandomPause(fixedSeconds: number): PauseSecondsRange {
  if (fixedSeconds === PAUSE_SECONDS.DEFAULT) return { min: RANDOM_PAUSE_SECONDS.DEFAULT_MIN, max: RANDOM_PAUSE_SECONDS.DEFAULT_MAX }
  if (fixedSeconds === PAUSE_SECONDS.MAX) return { min: PAUSE_SECONDS.MAX - RANDOM_PAUSE_SECONDS.DEFAULT_SPAN, max: PAUSE_SECONDS.MAX }
  return { min: fixedSeconds, max: Math.min(PAUSE_SECONDS.MAX, roundSeconds(fixedSeconds + RANDOM_PAUSE_SECONDS.DEFAULT_SPAN)) }
}

export function toPauseSearch(range: PauseSecondsRange): PauseSearch {
  return { pause: range.min, pauseMax: isFixedPause(range) ? undefined : range.max }
}

export function getShortestTimeoutSeconds(frames: number): number {
  return Math.ceil(frames * STEPS_PER_SECOND / DEFAULT_FRAMES_PER_SECOND) / STEPS_PER_SECOND
}

export function readInteger(value: unknown, minimum: number, maximum: number): number | undefined {
  return isIntegerAtLeast(value, minimum) && value <= maximum ? value : undefined
}

function readSeconds(value: unknown, { MIN, MAX }: { MIN: number; MAX: number }): number | undefined {
  return typeof value === 'number' && value >= MIN && value <= MAX ? value : undefined
}

function parsePauseRange(rawPause: unknown, rawPauseMax: unknown): PauseSearch {
  const min = readSeconds(rawPause, PAUSE_SECONDS)
  if (rawPauseMax === undefined) return { pause: min, pauseMax: undefined }
  const max = readSeconds(rawPauseMax, PAUSE_SECONDS)
  if (min === undefined || max === undefined || min > max) return { pause: undefined, pauseMax: undefined }
  return toPauseSearch({ min, max })
}

function resolvePauseSeconds({ pause = PAUSE_SECONDS.DEFAULT, pauseMax = pause }: PauseSearch): PauseSecondsRange {
  return { min: pause, max: pauseMax }
}

function readName(value: unknown): string | undefined {
  return typeof value === 'string' && value !== '' ? value : undefined
}

// The router parses `inputs=236` as a number.
function readNames(value: unknown): readonly string[] | undefined {
  const entries: unknown[] = Array.isArray(value) ? value : [value]
  const names = entries.flatMap((entry) => readName(typeof entry === 'number' ? String(entry) : entry) ?? [])
  return names.length > 0 && names.length === entries.length ? [...new Set(names)] : undefined
}

function readBoolean(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined
}

function isDrillSide(value: unknown): value is DrillSide {
  return typeof value === 'string' && Object.hasOwn(DRILL_SIDES, value)
}

function dropUndefined<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined)) as T
}

// The router keeps raw values for omitted keys.
export function parseDrillSearch(search: Record<string, unknown>): DrillSearch {
  const { scheme, returnDrill, returnToOptions, reps, side, delay, timeout, pause, pauseMax, minScore, inputs, buttons, views } = search
  return {
    scheme: readName(scheme),
    returnDrill: readName(returnDrill),
    returnToOptions: readBoolean(returnToOptions),
    reps: readInteger(reps, MIN_REPS, MAX_REPS),
    side: isDrillSide(side) ? side : undefined,
    delay: readInteger(delay, MIN_DELAY_FRAMES, MAX_DELAY_FRAMES),
    timeout: readSeconds(timeout, TIMEOUT_SECONDS),
    ...parsePauseRange(pause, pauseMax),
    minScore: readInteger(minScore, PASSING_SCORE.MIN, PASSING_SCORE.MAX),
    inputs: readNames(inputs),
    buttons: readNames(buttons),
    views: Array.isArray(views) && views.every((view) => isDrillView(view)) ? [...new Set(views)] : undefined,
  }
}

export function resolveDrillOptions(
  search: DrillSearch,
  settings: Required<DrillSettings>,
  exercise: Pick<InputExercise, 'reps' | 'views' | 'conditions'>,
): DrillOptions {
  return {
    side: search.side ?? settings.side,
    reps: search.reps ?? exercise.reps ?? DEFAULT_REPS,
    inputDelayFrames: search.delay ?? settings.inputDelayFrames,
    timeoutSeconds: search.timeout ?? TIMEOUT_SECONDS.DEFAULT,
    pauseSeconds: resolvePauseSeconds(search),
    minScore: search.minScore ?? exercise.conditions?.minScore ?? PASSING_SCORE.DEFAULT,
    inputs: search.inputs,
    buttons: search.buttons,
    views: search.views ?? getDefaultDrillViews(exercise),
  }
}

export function getDrillLinkSearch({ side, reps, inputDelayFrames, timeoutSeconds, pauseSeconds, minScore, inputs, buttons, views }: DrillOptions, schemeId: string): DrillSearch {
  return dropUndefined({ scheme: schemeId, side, reps, delay: inputDelayFrames, timeout: timeoutSeconds, ...toPauseSearch(pauseSeconds), minScore, inputs, buttons, views })
}
