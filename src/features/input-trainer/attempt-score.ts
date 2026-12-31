import { BUTTON_EDGE, type ButtonEdge } from '@/engine'
import { DIRECTION_STEP, type DirectionStep, type SignFacing } from '@/engine/implementations/2d/directions'
import { SEQUENCE_CHECK } from '@/engine/implementations/2d/sequence/checks'
import {
  BUTTON_TRIGGER_KIND,
  DIRECTION_PATTERN_KIND,
  getTriggerEdges,
  MAX_TRY_PAUSE_FRAMES,
  type ButtonEvent,
  type DirectionPattern,
  type DirectionStepMatch,
  type RotationPattern,
  type SequenceCommand,
  type TurnRoute,
} from '@/engine/implementations/2d/sequence/command'
import { CARDINALS_PER_ROTATION, CLOCKWISE, countCardinals, getSignedRingDelta } from '@/engine/implementations/2d/sequence/ring'
import { countsAsSameDirection } from '@/engine/implementations/2d/sequence/route-marks'
import { getDirectionStep, getRelativeStepIndex, HALF_RING, isStepInRegion } from '@/engine/implementations/2d/sequence/samples'
import { ATTEMPT_END_REASON } from '@/engine/implementations/game-modes/input-exercise'
import { MAX_SCORE as FULL_COST, MIN_SCORE as MIN_MISS_COST, NO_INPUT_SCORE } from '@/engine/observers/graders'
import type { MissedCheck, TargetAnalysis } from '@/engine/observers/input-analysis'
import { clipRuns, type InputRuns } from '@/features/controller/input-recorder'
import type { InputScheme } from '@/features/training/types'
import type { DrillAttempt } from './drill-session'

const DIRECTIONS_AFTER_REVERSAL = 2
const MOTION_COST = 60
const BUTTON_COST = FULL_COST - MOTION_COST
const MIN_TIMING_COST = MIN_MISS_COST
const MAX_TIMING_COST = 8
const MIN_INPUT_COST = MAX_TIMING_COST + 1
const OTHER_MOVE_COST = 10
const WRONG_STRENGTH_SHARE = 0.5

const TIMING_CHECKS: ReadonlySet<string> = new Set(Object.values(SEQUENCE_CHECK).filter((check) => (
  check !== SEQUENCE_CHECK.DOUBLE_TAP_DIRECTION && check !== SEQUENCE_CHECK.HELD_BUTTONS && check !== SEQUENCE_CHECK.MISSING_DIRECTION
)))
const MOTION_TIMING_CHECKS: ReadonlySet<string> = new Set([
  SEQUENCE_CHECK.BUTTON_WINDOW,
  SEQUENCE_CHECK.CHARGE_TO_BUTTON,
  SEQUENCE_CHECK.DIRECTION_STEP_GAP,
  SEQUENCE_CHECK.DOUBLE_TAP_HOLD,
  SEQUENCE_CHECK.DOUBLE_TAP_NEUTRAL,
  SEQUENCE_CHECK.TURN_DURATION,
])

export type ScoreTarget = {
  command: SequenceCommand
  buttonAliases: InputScheme['buttonAliases']
  buttonWindowFrames: number
}

type EnteredDirection = { step: DirectionStep; startTick: number; endTick: number; isHeldOver?: boolean }
type EnteredButton = { button: string; edge: ButtonEdge; tick: number; heldFrames: number }
type ScoredAttempt = Pick<DrillAttempt, 'result' | 'runs' | 'ignoredTicks' | 'heldBeforeGo'>
type Loss = { missing: number; short: number }

const NO_LOSS: Loss = { missing: 0, short: 0 }
const FULL_LOSS: Loss = { missing: 1, short: 0 }

function add(first: Loss, second: Loss): Loss {
  return { missing: first.missing + second.missing, short: first.short + second.short }
}

function scale({ missing, short }: Loss, factor: number): Loss {
  return { missing: missing * factor, short: short * factor }
}

function capLoss({ missing, short }: Loss): Loss {
  const cappedMissing = Math.min(1, missing)
  return { missing: cappedMissing, short: Math.min(1 - cappedMissing, short) }
}

function getTotal({ missing, short }: Loss): number {
  return missing + short
}

function pickSmallest(losses: readonly Loss[]): Loss {
  return losses.reduce((best, loss) => getTotal(loss) < getTotal(best) ? loss : best)
}

function getEnteredDirections(runs: InputRuns, facing: SignFacing): EnteredDirection[] {
  const entered: EnteredDirection[] = []
  for (const { direction, startTick, frames } of runs) {
    const step = getDirectionStep(direction, facing)
    const last = entered.at(-1)
    if (last?.step === step && last.endTick + 1 === startTick) last.endTick += frames
    else entered.push({ step, startTick, endTick: startTick + frames - 1 })
  }
  return entered
}

function getEnteredButtons(runs: InputRuns, { ignoredTicks, heldBeforeGo }: Pick<ScoredAttempt, 'ignoredTicks' | 'heldBeforeGo'>): EnteredButton[] {
  const entered: EnteredButton[] = []
  const presses = new Map<string, EnteredButton>()
  let previouslyHeld: readonly string[] = []
  for (const { held, startTick, frames } of runs) {
    for (const button of previouslyHeld.filter((other) => !held.includes(other))) {
      entered.push({ button, edge: BUTTON_EDGE.RELEASE, tick: startTick, heldFrames: 0 })
      presses.delete(button)
    }
    for (const button of held) {
      const press = presses.get(button)
      if (press) press.heldFrames += frames
      else if (!previouslyHeld.includes(button) && !(ignoredTicks.includes(startTick) && heldBeforeGo.includes(button))) {
        const newPress = { button, edge: BUTTON_EDGE.PRESS, tick: startTick, heldFrames: frames }
        entered.push(newPress)
        presses.set(button, newPress)
      }
    }
    previouslyHeld = held
  }
  return entered
}

function isNeutral({ step }: Pick<EnteredDirection, 'step'>): boolean {
  return step === DIRECTION_STEP.NEUTRAL
}

function acceptsStep({ accepts }: DirectionStepMatch, { step }: EnteredDirection): boolean {
  return typeof accepts === 'string' ? isStepInRegion(step, accepts) : accepts.includes(step)
}

function measureCharge(step: DirectionStepMatch, entered: readonly EnteredDirection[], index: number): Loss {
  if (step.minHoldFrames === undefined) return NO_LOSS
  const last = entered[index]!
  let { startTick } = last
  for (const direction of entered.slice(0, index).reverse()) {
    if (direction.endTick + 1 !== startTick || !acceptsStep(step, direction)) break
    startTick = direction.startTick
  }
  return { missing: 0, short: Math.max(0, 1 - (last.endTick - startTick + 1) / step.minHoldFrames) }
}

function measureSteps(steps: readonly DirectionStepMatch[], entered: readonly EnteredDirection[], stepCount = steps.length): Loss {
  if (stepCount === 0) return NO_LOSS
  let losses: Loss[] = [NO_LOSS, ...entered.map(() => NO_LOSS)]
  for (const [stepIndex, step] of steps.entries()) {
    const next = [add(losses[0]!, FULL_LOSS)]
    for (const [index, direction] of entered.entries()) {
      const options = [next[index]!, add(losses[index + 1]!, FULL_LOSS)]
      if (acceptsStep(step, direction) && (stepIndex === 0 || !direction.isHeldOver)) options.push(add(losses[index]!, measureCharge(step, entered, index)))
      next.push(pickSmallest(options))
    }
    losses = next
  }
  return capLoss(scale(losses.at(-1)!, 1 / stepCount))
}

function countTurnMissing(
  part: readonly EnteredDirection[],
  needed: number,
  set: TurnRoute['directionSets'][number],
  previousEnd: EnteredDirection | undefined,
): { missing: number; end: EnteredDirection | undefined } {
  const matchedGroups = new Set<number>()
  let lastMatched: EnteredDirection | undefined
  for (const entry of part) {
    const group = set.findIndex((steps) => steps.includes(entry.step))
    if (group < 0) continue
    if (matchedGroups.size === 0 && countsAsSameDirection(previousEnd, entry, set)) continue
    matchedGroups.add(group)
    lastMatched = entry
  }
  return { missing: Math.max(0, needed - matchedGroups.size), end: lastMatched ?? previousEnd }
}

function countMissingInTurns(
  entered: readonly EnteredDirection[],
  turns: readonly number[],
  sets: TurnRoute['directionSets'],
  previousEnd?: EnteredDirection,
): number {
  const [needed, ...laterTurns] = turns
  if (needed === undefined) return 0
  if (laterTurns.length === 0) return Math.min(...sets.map((set) => countTurnMissing(entered, needed, set, previousEnd).missing))
  let fewest = Number.POSITIVE_INFINITY
  for (let end = 0; end <= entered.length; end += 1) {
    const part = entered.slice(0, end)
    const rest = entered.slice(end)
    for (const set of sets) {
      const { missing, end: turnEnd } = countTurnMissing(part, needed, set, previousEnd)
      fewest = Math.min(fewest, missing + countMissingInTurns(rest, laterTurns, sets, turnEnd))
    }
  }
  return fewest
}

function countMissingInRing(entered: readonly EnteredDirection[], { rotations, minDirections }: Pick<RotationPattern, 'rotations' | 'minDirections'>): number {
  const cardinalCount = rotations * CARDINALS_PER_ROTATION
  let fewest = Math.max(cardinalCount, minDirections)
  let turn: { first: number; last: number; progress: number; directions: number } | undefined
  for (const { step } of entered) {
    const index = getRelativeStepIndex(step)
    if (index === undefined || index === turn?.last) continue
    const delta = turn ? getSignedRingDelta(turn.last, index) : 0
    if (!turn || delta === HALF_RING) turn = { first: index, last: index, progress: 0, directions: 1 }
    else if (turn.progress * delta < 0) turn = { first: turn.last, last: index, progress: delta, directions: DIRECTIONS_AFTER_REVERSAL }
    else turn = { ...turn, last: index, progress: turn.progress + delta, directions: turn.directions + 1 }
    const cardinals = countCardinals(turn.first * (Math.sign(turn.progress) || CLOCKWISE), Math.abs(turn.progress))
    fewest = Math.min(fewest, Math.max(0, cardinalCount - cardinals, minDirections - turn.directions))
  }
  return fewest
}

function countSteps(pattern: DirectionPattern | undefined): number {
  return pattern?.kind === DIRECTION_PATTERN_KIND.SEQUENCE ? pattern.steps.length : Infinity
}

function measureMotion(pattern: DirectionPattern, entered: readonly EnteredDirection[], writtenSteps = countSteps(pattern)): Loss {
  switch (pattern.kind) {
    case DIRECTION_PATTERN_KIND.ALTERNATIVES:
      return pickSmallest(pattern.patterns.map((option) => measureMotion(option, entered, countSteps(pattern.patterns[0]))))
    case DIRECTION_PATTERN_KIND.TAP:
      return measureSteps([{ accepts: [pattern.step] }], entered.filter(({ isHeldOver }) => !isHeldOver))
    case DIRECTION_PATTERN_KIND.SEQUENCE:
      // Longer forms must preserve the cost per missing step.
      return measureSteps(pattern.steps, entered, Math.min(pattern.steps.length, writtenSteps))
    case DIRECTION_PATTERN_KIND.ROTATION: {
      const { rotations, directionSets, minDirections } = pattern
      if (!directionSets) return { missing: countMissingInRing(entered, pattern) / Math.max(rotations * CARDINALS_PER_ROTATION, minDirections), short: 0 }
      const directionCount = Math.min(...directionSets.map((set) => set.length))
      const turns = Array.from({ length: rotations }, (_, turn) => turn === rotations - 1 ? pattern.lastTurnDirections ?? directionCount : directionCount)
      const missing = countMissingInTurns(entered, turns, directionSets)
      return { missing: missing / turns.reduce((total, count) => total + count, 0), short: 0 }
    }
    default:
      return FULL_LOSS
  }
}

function getSequenceTurnExcess(
  { steps, maxFrames }: Extract<DirectionPattern, { kind: typeof DIRECTION_PATTERN_KIND.SEQUENCE }>,
  entered: readonly EnteredDirection[],
): number | undefined {
  const [firstStep, ...restSteps] = steps
  if (maxFrames === undefined || !firstStep || restSteps.length === 0) return undefined
  let bestExcess = Number.POSITIVE_INFINITY
  for (let start = 0; start < entered.length; start += 1) {
    const opening = entered[start]!
    if (!acceptsStep(firstStep, opening)) continue
    let openingEndTick = opening.endTick
    let nextStart = start + 1
    while (nextStart < entered.length && entered[nextStart]!.startTick === openingEndTick + 1 && acceptsStep(firstStep, entered[nextStart]!)) {
      openingEndTick = entered[nextStart]!.endTick
      nextStart += 1
    }
    let cursor = start + 1
    let lastTick: number | undefined
    let matchedAll = true
    for (const step of restSteps) {
      let found = -1
      for (let index = cursor; index < entered.length; index += 1) {
        const candidate = entered[index]!
        if (acceptsStep(step, candidate) && !candidate.isHeldOver) {
          found = index
          break
        }
      }
      if (found < 0) {
        matchedAll = false
        break
      }
      lastTick = entered[found]!.startTick
      cursor = found + 1
    }
    if (matchedAll && lastTick !== undefined) bestExcess = Math.min(bestExcess, Math.max(0, lastTick - openingEndTick - maxFrames))
  }
  return Number.isFinite(bestExcess) ? bestExcess : undefined
}

function getTurnExcess(pattern: DirectionPattern | undefined, entered: readonly EnteredDirection[]): number | undefined {
  if (!pattern) return undefined
  if (pattern.kind === DIRECTION_PATTERN_KIND.ALTERNATIVES) {
    const excesses = pattern.patterns.flatMap((option) => getTurnExcess(option, entered) ?? [])
    return excesses.length > 0 ? Math.min(...excesses) : undefined
  }
  return pattern.kind === DIRECTION_PATTERN_KIND.SEQUENCE ? getSequenceTurnExcess(pattern, entered) : undefined
}

function hasSameType(first: string, second: string, aliases: ScoreTarget['buttonAliases'] = {}): boolean {
  return Object.values(aliases).some((buttons) => buttons.includes(first) && buttons.includes(second))
}

type NeededButton = { button: string; trigger: ButtonEvent['trigger'] }

function matchesTrigger({ edge }: EnteredButton, { trigger }: Pick<ButtonEvent, 'trigger'>): boolean {
  return getTriggerEdges(trigger.kind).includes(edge)
}

function measurePress({ heldFrames }: EnteredButton, { trigger }: NeededButton): Loss {
  return trigger.kind === BUTTON_TRIGGER_KIND.HOLD ? { missing: 0, short: Math.max(0, 1 - heldFrames / trigger.minFrames) } : NO_LOSS
}

function assignButtons([needed, ...others]: readonly NeededButton[], entered: readonly EnteredButton[], aliases: ScoreTarget['buttonAliases']): Loss {
  if (!needed) return NO_LOSS
  const usable = entered.filter((press) => matchesTrigger(press, needed))
  const withButton = (button: string, loss: Loss) => add(loss, assignButtons(others, entered.filter((press) => press.button !== button), aliases))
  const exact = usable.filter(({ button }) => button === needed.button)
  if (exact.some((press) => getTotal(measurePress(press, needed)) === 0)) return withButton(needed.button, NO_LOSS)
  const similar = new Set(usable.filter(({ button }) => button !== needed.button && hasSameType(button, needed.button, aliases)).map(({ button }) => button))
  return pickSmallest([
    ...(exact.length > 0 ? [withButton(needed.button, pickSmallest(exact.map((press) => measurePress(press, needed))))] : []),
    ...[...similar].map((button) => withButton(button, { missing: WRONG_STRENGTH_SHARE, short: 0 })),
    add(FULL_LOSS, assignButtons(others, entered, aliases)),
  ])
}

function measureButtons(events: readonly ButtonEvent[], entered: readonly EnteredButton[], aliases: ScoreTarget['buttonAliases']): Loss {
  const combinations = events.reduce<NeededButton[][]>((chosen, { groups, trigger }) => (
    chosen.flatMap((buttons) => groups.map((group) => [...buttons, ...group.map((button) => ({ button, trigger }))]))
  ), [[]])
  return pickSmallest(combinations.map((needed) => needed.length === 0 ? NO_LOSS : scale(assignButtons(needed, entered, aliases), 1 / needed.length)))
}

function hasRightButton(events: readonly ButtonEvent[], entered: readonly EnteredButton[]): boolean {
  return events.some((event) => entered.some((press) => matchesTrigger(press, event) && event.groups.some((group) => group.includes(press.button))))
}

function isNewTry(previous: EnteredDirection | undefined, tick: number): boolean {
  return previous !== undefined && tick - previous.endTick - 1 > MAX_TRY_PAUSE_FRAMES
}

function splitTries(entered: readonly EnteredDirection[], endTick: number | undefined): EnteredDirection[][] {
  const tries: EnteredDirection[][] = [[]]
  let previous: EnteredDirection | undefined
  // A leading neutral can satisfy the first step.
  const startTry = () => tries.push(tries.at(-1)!.slice(-1).filter((direction) => isNeutral(direction)))
  for (const direction of entered) {
    if (!isNeutral(direction)) {
      if (isNewTry(previous, direction.startTick)) startTry()
      previous = direction
    }
    tries.at(-1)!.push(direction)
  }
  if (endTick === undefined) return tries
  if (isNewTry(previous, endTick)) startTry()
  return tries.slice(-1)
}

type DoubleTap = { first: EnteredDirection; second: EnteredDirection }

function findDoubleTaps(entered: readonly EnteredDirection[]): DoubleTap[] {
  const directions = entered.filter((direction) => !isNeutral(direction))
  return directions.slice(1).flatMap((second, index) => {
    const first = directions[index]!
    return first.step === second.step ? [{ first, second }] : []
  })
}

// The reader reports only the first double-tap violation.
function getDoubleTapExcess({ check, tick, inputs, span }: MissedCheck, taps: readonly DoubleTap[], maxFrames: number): number {
  const isDoubleTapStepGap = check === SEQUENCE_CHECK.DIRECTION_STEP_GAP
    && inputs?.direction !== undefined
    && inputs.direction === inputs.nextDirection
  if (check !== SEQUENCE_CHECK.DOUBLE_TAP_HOLD && check !== SEQUENCE_CHECK.DOUBLE_TAP_NEUTRAL && !isDoubleTapStepGap) return 0
  const missedTick = inputs?.directionTick ?? span?.startTick ?? tick
  const tap = check === SEQUENCE_CHECK.DOUBLE_TAP_HOLD
    ? taps.find(({ first }) => first.startTick === missedTick)
    : taps.filter(({ second }) => second.startTick <= missedTick && (inputs?.direction === undefined || second.step === inputs.direction)).at(-1)
  if (!tap) return 0
  const { first, second } = tap
  const lengths = [first.endTick - first.startTick + 1, second.startTick - first.endTick - 1]
  return lengths.reduce((total, frames) => total + Math.max(0, frames - maxFrames), 0)
}

type TimingEntry = {
  stage: number
  directions: readonly EnteredDirection[]
  doubleTapFrames?: number
  motionMissing: number
  tryStartTick?: number
  turnExcess: number
}

function isTimingMissApplicable(miss: MissedCheck, { stage, motionMissing, tryStartTick }: TimingEntry): boolean {
  if (miss.stage !== stage || !TIMING_CHECKS.has(miss.check)) return false
  // Short holds already contribute to loss.short.
  if (miss.check === SEQUENCE_CHECK.HOLD_DURATIONS && miss.actual < miss.allowed) return false
  if (MOTION_TIMING_CHECKS.has(miss.check)) {
    if (motionMissing >= 1) return false
    const missTick = miss.inputs?.directionTick ?? miss.tick
    if (tryStartTick !== undefined && missTick < tryStartTick) return false
  }
  return true
}

function getTimingCost({ missed = [], earlyInputs = [] }: Pick<Partial<TargetAnalysis>, 'missed' | 'earlyInputs'> = {}, entry: TimingEntry): number {
  const { stage, directions, doubleTapFrames = Infinity, turnExcess } = entry
  const early = earlyInputs.filter(({ inputs }) => inputs.some((input) => input.stage === stage)).at(-1)
  if (early) return Math.min(MAX_TIMING_COST, early.framesEarly)
  const taps = findDoubleTaps(directions)
  const misses = missed
    .filter((miss) => isTimingMissApplicable(miss, entry))
    .map((miss) => Math.max(MIN_TIMING_COST, Math.abs(miss.actual - miss.allowed), getDoubleTapExcess(miss, taps, doubleTapFrames)))
  const reported = misses.length > 0 ? Math.min(...misses) : 0
  return Math.min(MAX_TIMING_COST, Math.max(reported, turnExcess))
}

function isOnlyNeutral(pattern: DirectionPattern | undefined): boolean {
  return pattern?.kind === DIRECTION_PATTERN_KIND.SEQUENCE && pattern.steps.every(({ accepts }) => (
    typeof accepts !== 'string' && accepts.every((step) => isNeutral({ step }))
  ))
}

function isHeldAt({ startTick, endTick }: EnteredDirection, tick: number | undefined): boolean {
  return tick !== undefined && startTick <= tick && endTick >= tick
}

type StageEntry = { directions: readonly EnteredDirection[]; buttons: readonly EnteredButton[]; endTick?: number; isCancel: boolean }
type DirectionMeasurement = { loss: Loss; tryStartTick?: number; turnExcess: number }
type StageMeasurement = { loss: Loss; motionLoss: Loss; framesEarly: number; tryStartTick?: number; turnExcess: number }

function measureStage(stage: SequenceCommand['stages'][number], { directions, buttons: entered, endTick, isCancel }: StageEntry, { buttonAliases, buttonWindowFrames }: ScoreTarget): StageMeasurement {
  const { directions: pattern, buttons = [] } = stage
  const motionEndTick = isCancel ? undefined : endTick
  const staysNeutral = isOnlyNeutral(pattern)
  const measureDirections = (lateFrames: number): DirectionMeasurement => {
    if (staysNeutral) return { loss: directions.some((direction) => isNeutral(direction) && isHeldAt(direction, endTick)) ? NO_LOSS : FULL_LOSS, turnExcess: 0 }
    if (!pattern) return { loss: NO_LOSS, turnExcess: 0 }
    const limitTick = motionEndTick === undefined ? undefined : motionEndTick + lateFrames
    const enteredDirections = limitTick === undefined
      ? directions
      : directions
        .filter(({ startTick }) => startTick <= limitTick)
        .map((direction) => direction.endTick > limitTick ? { ...direction, endTick: limitTick } : direction)
    const tries = splitTries(enteredDirections, motionEndTick)
    return tries.map((steps) => {
      const loss = measureMotion(pattern, steps)
      const tryStartTick = steps.find((direction) => !isNeutral(direction))?.startTick
      const turnExcess = loss.missing === 0 ? (getTurnExcess(pattern, steps) ?? 0) : 0
      return { loss, tryStartTick, turnExcess }
    }).reduce((best, measured) => {
      const difference = getTotal(measured.loss) - getTotal(best.loss) || measured.turnExcess - best.turnExcess
      return difference < 0 ? measured : best
    })
  }
  const getButtonsUpTo = (lateFrames: number) => endTick === undefined ? [] : entered.filter(({ tick }) => (
    tick >= endTick - buttonWindowFrames && tick <= endTick + buttonWindowFrames + lateFrames
  ))
  const measureEntered = (lateFrames: number) => buttons.length > 0 ? measureButtons(buttons, getButtonsUpTo(lateFrames), buttonAliases) : NO_LOSS
  const motionShare = (buttons.length > 0 ? MOTION_COST : FULL_COST) / FULL_COST
  // Neutral alone earns no credit.
  const buttonShare = (pattern && !staysNeutral ? BUTTON_COST : FULL_COST) / FULL_COST
  const combine = (motion: Loss, button: Loss): Loss => capLoss(add(scale(motion, motionShare), scale(button, buttonShare)))
  const initialDirections = measureDirections(0)
  const loss = combine(initialDirections.loss, measureEntered(0))
  const initial: StageMeasurement = { loss, motionLoss: initialDirections.loss, framesEarly: 0, tryStartTick: initialDirections.tryStartTick, turnExcess: initialDirections.turnExcess }
  if (loss.missing === 0 || endTick === undefined || !hasRightButton(buttons, getButtonsUpTo(0))) return initial
  for (let framesEarly = 1; framesEarly <= MAX_TIMING_COST; framesEarly += 1) {
    const delayed = measureDirections(framesEarly)
    const completed = combine(delayed.loss, measureEntered(framesEarly))
    if (completed.missing === 0) return { loss: completed, motionLoss: delayed.loss, framesEarly, tryStartTick: delayed.tryStartTick, turnExcess: delayed.turnExcess }
  }
  return initial
}

function isCancelStage({ stages, cancelledMove }: SequenceCommand, index: number): boolean {
  const cancels = stages.map(({ directions, buttons }) => directions !== undefined && buttons !== undefined)
  return cancelledMove !== undefined && index === cancels.lastIndexOf(true)
}

function getMissCost({ result, runs, ...held }: ScoredAttempt, facing: SignFacing, target: ScoreTarget): number {
  const { stages } = target.command
  const { analysis } = result.report ?? {}
  const completedStages = Math.min(analysis?.stageTimings.length ?? 0, stages.length - 1)
  const stageCost = FULL_COST / stages.length
  const unreachedCost = (stages.length - completedStages - 1) * stageCost
  if (result.reason === ATTEMPT_END_REASON.EARLY_INPUT) {
    return Math.min(MAX_TIMING_COST, analysis?.earlyInputs?.at(-1)?.framesEarly ?? MIN_TIMING_COST) + unreachedCost
  }
  const previousTick = analysis?.stageTimings[completedStages - 1]?.endTick ?? -1
  const stage = stages[completedStages]!
  const isCancel = isCancelStage(target.command, completedStages)
  const moveTick = result.command && result.command.tick > previousTick ? result.command.tick : undefined
  // An early button can trigger a move before the motion ends.
  const lastTick = moveTick === undefined || isCancel ? result.tick : moveTick + target.buttonWindowFrames + MAX_TIMING_COST
  const allDirections = getEnteredDirections(clipRuns(runs, 0, lastTick), facing)
  const isSecondDashTap = completedStages > 0 && stage.directions?.kind === DIRECTION_PATTERN_KIND.TAP && stage.doubleTapFrames !== undefined
  const tapDeadline = isSecondDashTap ? previousTick + 1 + MAX_TRY_PAUSE_FRAMES : Number.POSITIVE_INFINITY
  const directions = allDirections
    .filter((direction) => direction.endTick > previousTick && direction.startTick <= tapDeadline)
    .map((direction) => ({ ...direction, isHeldOver: direction.startTick <= previousTick }))
  const edges = stage.buttons?.flatMap(({ trigger }) => getTriggerEdges(trigger.kind)) ?? []
  // Holds may outlast the motion window.
  const buttons = getEnteredButtons(moveTick === undefined || isCancel ? clipRuns(runs, 0, lastTick) : runs, held)
    .filter(({ edge, tick }) => tick > previousTick && tick <= lastTick && edges.includes(edge))
  const endTicks = moveTick === undefined ? [undefined, ...buttons.map(({ tick }) => tick)] : [moveTick]
  const { loss, motionLoss, framesEarly, tryStartTick, turnExcess } = endTicks
    .map((endTick) => measureStage(stage, { directions, buttons, endTick, isCancel }, target))
    .reduce((best, measured) => {
      const difference = getTotal(measured.loss) - getTotal(best.loss) || measured.framesEarly - best.framesEarly || measured.turnExcess - best.turnExcess
      return difference < 0 ? measured : best
    })
  const inputCost = loss.missing > 0 ? Math.max(MIN_INPUT_COST, loss.missing * stageCost) : 0
  const cost = inputCost + loss.short * stageCost
  const timingCost = framesEarly || getTimingCost(analysis, {
    stage: completedStages,
    directions: allDirections,
    doubleTapFrames: stage.doubleTapFrames,
    motionMissing: motionLoss.missing,
    tryStartTick,
    turnExcess,
  })
  const stageMissCost = Math.min(stageCost, cost + timingCost)
  return (stageMissCost || OTHER_MOVE_COST) + unreachedCost
}

export function scoreAttempt(attempt: ScoredAttempt, facing: SignFacing, target: ScoreTarget): number {
  const { result } = attempt
  if (result.success || result.reason === ATTEMPT_END_REASON.SCORE_TOO_LOW) return result.report?.score ?? NO_INPUT_SCORE
  if (result.reason === ATTEMPT_END_REASON.NO_INPUT) return NO_INPUT_SCORE
  return -Math.min(FULL_COST, Math.max(MIN_MISS_COST, Math.round(getMissCost(attempt, facing, target))))
}
