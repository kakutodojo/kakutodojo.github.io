import { isIntegerAtLeast, isRecord, MATCHED_INPUT_KIND, type InputHistorySample, type MatchedInput } from '@/engine'
import { GRADE_MARK_KEYS, NO_GRADER } from '@/engine/observers/graders'
import type { StageGrading } from '@/engine/observers/input-analysis'
import { DIRECTION_STEP, type DirectionStep, type SignFacing } from '../directions'
import { INPUT_EDGE_FRAMES, MIN_HOLD_FRAMES, MIN_ROTATION_DIRECTIONS, type OrderedTurnRoute, type RouteGrading, type TurnRoute } from './command'
import { CLOCKWISE, COUNTER_CLOCKWISE } from './ring'
import { getDirectionStep, getRelativeStepIndex, HALF_RING, RELATIVE_STEP_RING } from './samples'
import { isDirectionStep, readFrames, readOptionalFrames, type RawRecord } from './validation'

export type DirectionSet = TurnRoute['directionSets'][number]
type DirectionEntry = Extract<MatchedInput, { kind: typeof MATCHED_INPUT_KIND.DIRECTION }>
type StepEntry = { step: string }
type RouteStep = { index: number; accepts: readonly DirectionStep[] }

const MIN_ROTATION_COUNT = 1
const TURN_WAYS = [CLOCKWISE, COUNTER_CLOCKWISE] as const

function includesStep(steps: readonly DirectionStep[], { step }: StepEntry): boolean {
  return steps.some((accepted) => accepted === step)
}

export function countsAsSameDirection(first: StepEntry | undefined, second: StepEntry | undefined, set: DirectionSet): boolean {
  if (!first || !second) return false
  return first.step === second.step || set.some((steps) => includesStep(steps, first) && includesStep(steps, second))
}

function findTurnRoute(entries: readonly StepEntry[], set: DirectionSet, directionCount: number, previous: RouteStep | undefined): RouteStep[] | undefined {
  const route: RouteStep[] = []
  for (const [index, entry] of entries.entries()) {
    const accepts = set.find((steps) => includesStep(steps, entry))
    if (!accepts || index <= (previous?.index ?? -1) || route.some((step) => step.accepts === accepts)) continue
    if (route.length === 0 && countsAsSameDirection(entries[previous?.index ?? -1], entry, set)) continue
    route.push({ index, accepts })
    if (route.length === directionCount) return route
  }
  return undefined
}

function findRoute(entries: readonly StepEntry[], turnRoute: TurnRoute, turn = 1, previous?: RouteStep): RouteStep[] | undefined {
  const { directionSets, rotations, lastTurnDirections } = turnRoute
  const isLastTurn = turn === rotations
  for (const set of directionSets) {
    const route = findTurnRoute(entries, set, isLastTurn ? lastTurnDirections ?? set.length : set.length, previous)
    const rest = !route || isLastTurn ? [] : findRoute(entries, turnRoute, turn + 1, route.at(-1))
    if (route && rest) return [...route, ...rest]
  }
  return undefined
}

function isUnbroken(first: DirectionEntry, second: DirectionEntry): boolean {
  return first.tick + first.durationFrames === second.tick
}

// An accepted diagonal can start the step early.
function findOrderedRoute(directions: readonly DirectionEntry[], matched: readonly DirectionEntry[], { steps }: OrderedTurnRoute): RouteStep[] | undefined {
  if (matched.length !== steps.length) return undefined
  const route: RouteStep[] = []
  for (const [position, { tick }] of matched.entries()) {
    const accepts = steps[position]!
    const firstIndex = (route.at(-1)?.index ?? -1) + 1
    let index = directions.findIndex((entry) => entry.tick === tick)
    if (index < firstIndex) return undefined
    while (index > firstIndex && includesStep(accepts, directions[index - 1]!) && isUnbroken(directions[index - 1]!, directions[index]!)) index -= 1
    route.push({ index, accepts })
  }
  return route
}

// Ordered matches omit intervening directions.
function listTurnDirections(matched: readonly DirectionEntry[], samples: readonly InputHistorySample<SignFacing>[]): DirectionEntry[] {
  const [first, last] = [matched[0], matched.at(-1)]
  if (!first || !last) return []
  const directions: DirectionEntry[] = []
  let previousStep: DirectionStep | undefined
  for (const { direction, facing, tick } of samples) {
    if (tick < first.tick || tick > last.tick + last.durationFrames - 1) continue
    const step = getDirectionStep(direction, facing)
    const previous = directions.at(-1)
    if (step === previousStep && previous) previous.durationFrames += step === DIRECTION_STEP.NEUTRAL ? 0 : 1
    else if (step !== DIRECTION_STEP.NEUTRAL) directions.push({ kind: MATCHED_INPUT_KIND.DIRECTION, stage: first.stage, step, tick, durationFrames: 1, gapFromPrevious: previous && tick - previous.tick })
    previousStep = step
  }
  return directions
}

function getRingDistance(from: StepEntry, to: StepEntry, way: number): number {
  const getPosition = ({ step }: StepEntry) => (isDirectionStep(step) ? getRelativeStepIndex(step) : undefined) ?? 0
  const { length } = RELATIVE_STEP_RING
  return ((getPosition(to) - getPosition(from)) * way + length) % length
}

function findOnTheWay(between: readonly DirectionEntry[], from: DirectionEntry, to: DirectionEntry): DirectionEntry[] {
  const ways = TURN_WAYS.map((way) => {
    const distance = getRingDistance(from, to, way)
    let reached = 0
    return distance > HALF_RING ? [] : between.filter((entry) => {
      const position = getRingDistance(from, entry, way)
      if (position <= reached || position >= distance) return false
      reached = position
      return true
    })
  })
  return ways.reduce((longest, way) => way.length > longest.length ? way : longest, [])
}

function getStageGrading(directions: readonly DirectionEntry[], route: readonly RouteStep[], { gradings }: Pick<TurnRoute, 'gradings'>): Omit<StageGrading, 'stage'> | undefined {
  const grading = gradings?.find((candidate) => (
    candidate.route.length === route.length && route.every(({ accepts }, position) => accepts.includes(candidate.route[position]!))
  ))
  return grading && {
    motion: grading.motion,
    lengths: route.flatMap(({ index }, position) => {
      if (position === 0 || position === route.length - 1) return []
      const length = grading.length?.[grading.route[position]!]
      return length ? [{ tick: directions[index]!.tick, ...length }] : []
    }),
  }
}

type MarkedRoute = { matched: readonly MatchedInput[]; grading?: Omit<StageGrading, 'stage'> }

export function markRoute(matched: readonly MatchedInput[], turnRoute: TurnRoute | OrderedTurnRoute | undefined, samples: readonly InputHistorySample<SignFacing>[]): MarkedRoute {
  if (!turnRoute) return { matched }
  const isDirection = (entry: MatchedInput) => entry.kind === MATCHED_INPUT_KIND.DIRECTION
  const matchedDirections = matched.filter((entry) => isDirection(entry))
  const directions = listTurnDirections(matchedDirections, samples)
  const route = 'steps' in turnRoute ? findOrderedRoute(directions, matchedDirections, turnRoute) : findRoute(directions, turnRoute)
  if (!route) return { matched }
  const needed = route.map(({ index }) => directions[index]!)
  const counted = needed.flatMap((entry, position) => {
    const next = needed[position + 1]
    return next ? [entry, ...findOnTheWay(directions.slice(route[position]!.index + 1, route[position + 1]!.index), entry, next)] : [entry]
  })
  return {
    matched: [
      ...directions.map((entry) => counted.includes(entry) ? entry : { ...entry, optional: true as const }),
      ...matched.filter((entry) => !isDirection(entry)),
    ],
    grading: getStageGrading(directions, route, turnRoute),
  }
}

function isFilledArray(list: unknown): list is unknown[] {
  return Array.isArray(list) && list.length > 0
}

function isStepList(list: unknown): list is DirectionStep[] {
  return isFilledArray(list) && list.every(isDirectionStep)
}

const GRADE_MARK_KEY_SET: ReadonlySet<string> = new Set(GRADE_MARK_KEYS)
const GRADER_SIDE_KEYS: ReadonlySet<string> = new Set(['short', 'long'])

function isGradeMarks(value: unknown): boolean {
  if (!isRecord(value)) return false
  const keys = Object.keys(value)
  if (keys.length === 0 || keys.some((key) => !GRADE_MARK_KEY_SET.has(key))) return false
  let previous = 0
  for (const key of GRADE_MARK_KEYS) {
    const mark = value[key]
    if (mark === undefined) continue
    if (!isIntegerAtLeast(mark, MIN_HOLD_FRAMES) || mark <= previous) return false
    previous = mark
  }
  return previous > 0
}

function isGrader(value: unknown): boolean {
  if (!isRecord(value)) return false
  const entries = Object.entries(value)
  return entries.length > 0 && entries.every(([key, side]) => GRADER_SIDE_KEYS.has(key) && (side === undefined || isGradeMarks(side)))
    && (value.short !== undefined || value.long !== undefined)
}

function isLengthGrading(value: unknown): boolean {
  if (!isRecord(value)) return false
  const { perfect, grader } = value
  return (perfect === undefined || isIntegerAtLeast(perfect, MIN_HOLD_FRAMES)) && (grader === undefined || grader === NO_GRADER || isGrader(grader))
}

function isRouteGrading(value: unknown): value is RouteGrading {
  if (!isRecord(value) || !isStepList(value.route)) return false
  const { length, motion } = value
  const hasLengths = length === undefined || (isRecord(length) && Object.entries(length).every(([step, grading]) => isDirectionStep(step) && isLengthGrading(grading)))
  const hasMotion = motion === undefined || (isRecord(motion) && isIntegerAtLeast(motion.perfect, INPUT_EDGE_FRAMES) && (motion.grader === undefined || isGrader(motion.grader)))
  return hasLengths && hasMotion
}

function readGradings(value: unknown, commandId: string): RouteGrading[] | undefined {
  if (value === undefined) return undefined
  if (!Array.isArray(value) || !value.every(isRouteGrading)) throw new Error(`Command “${commandId}” has invalid rotation gradings.`)
  return value
}

function readDirectionSets(value: unknown, commandId: string): DirectionSet[] | undefined {
  if (value === undefined) return undefined
  const isDirectionSet = (set: unknown): set is DirectionSet => isFilledArray(set) && set.every(isStepList)
  if (!isFilledArray(value) || !value.every(isDirectionSet)) throw new Error(`Command “${commandId}” has invalid rotation directionSets.`)
  return value
}

export function readTurn(value: RawRecord, commandId: string): Omit<TurnRoute, 'directionSets'> & Partial<Pick<TurnRoute, 'directionSets'>> {
  return {
    rotations: readFrames(value, 'rotations', MIN_ROTATION_COUNT, commandId, 'rotation count'),
    directionSets: readDirectionSets(value.directionSets, commandId),
    lastTurnDirections: readOptionalFrames(value, 'lastTurnDirections', MIN_ROTATION_DIRECTIONS, commandId, 'rotation lastTurnDirections'),
    gradings: readGradings(value.gradings, commandId),
  }
}

export function readOrderedTurn(value: unknown, commandId: string): Pick<TurnRoute, 'gradings'> | undefined {
  if (value === undefined) return undefined
  if (!isRecord(value)) throw new Error(`Command “${commandId}” has an invalid turn.`)
  return { gradings: readGradings(value.gradings, commandId) }
}
