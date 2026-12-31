import { BUTTON_EDGE, getPresses, MATCHED_INPUT_KIND, type MatchedInput } from '@/engine'
import { toTickSpan } from '@/engine/observers/input-analysis'
import { SEQUENCE_CHECK } from '../checks'
import { getButtonLead, getCancelledMove } from '../features/cancelled-move'
import { INPUT_EDGE_FRAMES, type CancelledMove } from '../command'
import { toLimit } from '../limits'
import { getButtonInputs, getDirections, measureButtons } from '../matched-inputs'
import { getEarliestTick } from '../partials'
import type { CompiledStage, ConstraintResult, MatchConstraint, MatchContext, StageMatch } from '../types'

const MIN_BUTTON_OFFSET_FRAMES = 0
const MAX_CANCEL_START_SHORTFALL_FRAMES = 0
const MAX_CANCEL_BUTTON_OFFSET_FRAMES = 0

type DirectionSample = { direction: string; tick: number }
type TimingMatch = Pick<StageMatch, 'matched' | 'heldUntilTick'>
type TimingContext = Pick<MatchContext, 'config' | 'player'>

function getDirectionSample(entry: MatchedInput): DirectionSample | undefined {
  if (entry.kind === MATCHED_INPUT_KIND.DIRECTION) return { direction: entry.step, tick: entry.tick }
  if (entry.kind === MATCHED_INPUT_KIND.HOLD && entry.inputKind === MATCHED_INPUT_KIND.DIRECTION) {
    return { direction: entry.input, tick: entry.endTick ?? entry.startTick }
  }
  return undefined
}

function getFinalDirection({ matched }: TimingMatch): DirectionSample | undefined {
  return matched.flatMap((entry) => getDirectionSample(entry) ?? []).sort((first, second) => first.tick - second.tick).at(-1)
}

function getEarliestButtonTick({ matched }: TimingMatch): number | undefined {
  return getEarliestTick(getButtonInputs(matched).map((input) => input.tick))
}

function checkCancelStart(stage: StageMatch): ConstraintResult {
  const lead = getButtonLead(stage)
  if (!lead) return { ok: false, actual: 0, allowed: INPUT_EDGE_FRAMES, span: toTickSpan(stage.endTick) }
  if (lead.frames >= INPUT_EDGE_FRAMES) return { ok: true }
  return {
    ok: false,
    actual: INPUT_EDGE_FRAMES - lead.frames,
    allowed: MAX_CANCEL_START_SHORTFALL_FRAMES,
    inputs: {
      buttons: measureButtons(stage.matched, [lead.startTick]).filter(({ edge }) => edge === BUTTON_EDGE.PRESS),
      direction: getFinalDirection(stage)?.direction,
    },
    span: toTickSpan(lead.startTick),
  }
}

function getCancelTiming(stage: TimingMatch, { activeFrames, maxFrames }: CancelledMove, { player }: TimingContext) {
  const lead = getButtonLead(stage)
  if (!lead) return undefined
  const { startTick, directionTick } = lead
  const buttons = getPresses(stage.matched).map(({ button }) => button)
  const staysHeld = player.inputHistory.every(({ tick, held }) => (
    tick < startTick || tick > directionTick || buttons.every((button) => held.includes(button))
  ))
  return { ...lead, allowed: (staysHeld ? maxFrames : activeFrames) - INPUT_EDGE_FRAMES }
}

function getChargeEndTick({ matched }: TimingMatch): number | undefined {
  return matched.flatMap((entry) => (
    entry.kind === MATCHED_INPUT_KIND.HOLD && entry.inputKind === MATCHED_INPUT_KIND.DIRECTION && entry.endTick !== undefined ? [entry.endTick] : []
  )).at(-1)
}

function getChargeTiming(stage: TimingMatch, allowed: number | undefined) {
  if (allowed === undefined) return undefined
  const referenceTick = getChargeEndTick(stage)
  return referenceTick === undefined ? undefined : { referenceTick, allowed }
}

function getMotionTiming(stage: TimingMatch, definition: CompiledStage, { config }: TimingContext) {
  const finalDirection = getFinalDirection(stage)
  if (!finalDirection) return undefined
  return {
    finalDirection,
    referenceTick: stage.heldUntilTick ?? finalDirection.tick,
    allowed: definition.lateButtonFrames ?? config.lateButtonFrames,
  }
}

function measureMotionButton({ matched }: TimingMatch, { direction, tick }: DirectionSample, buttonTick: number) {
  return { inputs: { buttons: measureButtons(matched, [buttonTick]), direction, directionTick: tick }, span: toTickSpan(buttonTick) }
}

export const chargeToButtonConstraint: MatchConstraint = {
  id: SEQUENCE_CHECK.CHARGE_TO_BUTTON,
  appliesTo(command) {
    return command.stages.some(({ chargeToButtonFrames }) => chargeToButtonFrames !== undefined)
  },
  measureLimits({ command, stages }, stageIndex) {
    const stage = stages[stageIndex]
    const timing = stage && getChargeTiming(stage, command.stages[stageIndex]?.chargeToButtonFrames)
    const buttonTick = stage && getEarliestButtonTick(stage)
    if (!timing || buttonTick === undefined) return []
    return [toLimit({
      check: SEQUENCE_CHECK.CHARGE_TO_BUTTON,
      tick: buttonTick,
      actual: buttonTick - timing.referenceTick,
      allowed: timing.allowed,
      inputs: { buttons: measureButtons(stage.matched, [buttonTick]) },
    }, INPUT_EDGE_FRAMES)]
  },
  check(candidate) {
    const stage = candidate.stages.at(-1)
    const timing = stage && getChargeTiming(stage, candidate.command.stages[candidate.currentStage]?.chargeToButtonFrames)
    if (!timing) return { ok: true }
    const buttonTick = getEarliestButtonTick(stage)
    if (buttonTick === undefined) return { ok: true }
    const { referenceTick, allowed } = timing
    const actual = buttonTick - referenceTick
    return actual <= allowed ? { ok: true } : { ok: false, actual, allowed, span: toTickSpan(buttonTick) }
  },
}

export const cancelWindowConstraint: MatchConstraint = {
  id: SEQUENCE_CHECK.CANCEL_WINDOW,
  appliesTo(command) {
    return getCancelledMove(command) !== undefined
  },
  measureLimits({ command, stages }, stageIndex, context) {
    const stage = stages[stageIndex]
    const cancelledMove = getCancelledMove(command, stageIndex)
    const timing = stage && cancelledMove && getCancelTiming(stage, cancelledMove, context)
    if (!timing) return []
    const { directionTick, startTick, allowed } = timing
    return [toLimit({
      check: SEQUENCE_CHECK.CANCEL_WINDOW,
      tick: directionTick,
      actual: directionTick - startTick,
      allowed,
    }, cancelledMove.minFrames - INPUT_EDGE_FRAMES)]
  },
  check(candidate, context) {
    const stage = candidate.stages.at(-1)
    const cancelledMove = getCancelledMove(candidate.command, candidate.currentStage)
    const timing = stage && cancelledMove && getCancelTiming(stage, cancelledMove, context)
    if (!timing) return { ok: true }
    const { directionTick, startTick, allowed } = timing
    const actual = directionTick - startTick
    return actual <= allowed ? { ok: true } : { ok: false, actual, allowed, span: toTickSpan(directionTick) }
  },
}

export const buttonWindowConstraint: MatchConstraint = {
  id: SEQUENCE_CHECK.BUTTON_WINDOW,
  appliesTo(command) {
    return command.stages.some((stage) => stage.directions !== undefined && stage.buttons !== undefined)
  },
  measureLimits({ command, stages }, stageIndex, context) {
    const stage = stages[stageIndex]
    const definition = command.stages[stageIndex]
    if (!stage || !definition?.directions || !definition.buttons || getCancelledMove(command, stageIndex)) return []
    const motion = getMotionTiming(stage, definition, context)
    const buttonTick = getEarliestButtonTick(stage)
    if (!motion || buttonTick === undefined) return []
    return [toLimit({
      check: SEQUENCE_CHECK.BUTTON_WINDOW,
      tick: buttonTick,
      actual: Math.max(MIN_BUTTON_OFFSET_FRAMES, buttonTick - motion.referenceTick),
      allowed: motion.allowed,
      ...measureMotionButton(stage, motion.finalDirection, buttonTick),
    }, MIN_BUTTON_OFFSET_FRAMES)]
  },
  measureButtonWindow(command, stage, match, context) {
    const definition = command.stages[stage]
    if (!definition?.directions || !definition.buttons) return undefined
    const cancelledMove = getCancelledMove(command, stage)
    if (cancelledMove) {
      const referenceTick = getDirections(match.matched).at(-1)?.startTick
      if (referenceTick === undefined) return undefined
      const timing = getCancelTiming(match, cancelledMove, context)
      const allowed = timing?.allowed ?? cancelledMove.maxFrames - INPUT_EDGE_FRAMES
      return { stage, referenceTick, minOffset: -allowed, maxOffset: MAX_CANCEL_BUTTON_OFFSET_FRAMES, buttonTick: timing?.startTick }
    }
    const motion = getMotionTiming(match, definition, context)
    if (!motion) return undefined
    const charge = getChargeTiming(match, definition.chargeToButtonFrames)
    const { referenceTick, allowed } = charge && charge.referenceTick + charge.allowed < motion.referenceTick + motion.allowed ? charge : motion
    return {
      stage,
      referenceTick,
      minOffset: motion.finalDirection.tick + MIN_BUTTON_OFFSET_FRAMES - referenceTick,
      maxOffset: allowed,
      buttonTick: getEarliestButtonTick(match),
    }
  },
  check(candidate, context) {
    const stage = candidate.stages.at(-1)
    if (!stage) return { ok: true }
    const definition = candidate.command.stages[candidate.currentStage]
    if (!definition?.directions || !definition.buttons) return { ok: true }
    if (getCancelledMove(candidate.command, candidate.currentStage)) return checkCancelStart(stage)
    const motion = getMotionTiming(stage, definition, context)
    const buttonTick = getEarliestButtonTick(stage)
    if (!motion || buttonTick === undefined) return { ok: true }
    const { finalDirection, referenceTick, allowed } = motion
    const difference = buttonTick - finalDirection.tick
    const lateFrames = buttonTick - referenceTick
    if (lateFrames <= allowed && difference >= MIN_BUTTON_OFFSET_FRAMES) return { ok: true }
    const measured = measureMotionButton(stage, finalDirection, buttonTick)
    if (lateFrames > allowed) return { ok: false, actual: lateFrames, allowed, ...measured }
    return { ok: false, actual: difference, allowed: MIN_BUTTON_OFFSET_FRAMES, ...measured }
  },
}
