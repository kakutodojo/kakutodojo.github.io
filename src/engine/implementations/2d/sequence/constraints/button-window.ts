import { BUTTON_EDGE, getPresses, MATCHED_INPUT_KIND, type MatchedInput } from '@/engine'
import { toTickSpan, type MeasuredButton } from '@/engine/observers/input-analysis'
import { SEQUENCE_CHECK } from '../checks'
import { getButtonLead, getCancelledMove } from '../features/cancelled-move'
import { INPUT_EDGE_FRAMES, type CancelledMove } from '../command'
import { getButtonInputs, measureButtons } from '../matched-inputs'
import { getEarliestTick } from '../partials'
import type { ConstraintResult, MatchConstraint, MatchContext, StageMatch } from '../types'

const MIN_BUTTON_OFFSET_FRAMES = 0
const MAX_CANCEL_START_SHORTFALL_FRAMES = 0

type DirectionSample = { direction: string; tick: number }

function getDirectionSample(entry: MatchedInput): DirectionSample | undefined {
  if (entry.kind === MATCHED_INPUT_KIND.DIRECTION) return { direction: entry.step, tick: entry.tick }
  if (entry.kind === MATCHED_INPUT_KIND.HOLD && entry.inputKind === MATCHED_INPUT_KIND.DIRECTION) {
    return { direction: entry.input, tick: entry.endTick ?? entry.startTick }
  }
  return undefined
}

function getFinalDirection({ matched }: StageMatch): DirectionSample | undefined {
  return matched.flatMap((entry) => getDirectionSample(entry) ?? []).sort((first, second) => first.tick - second.tick).at(-1)
}

function getEarliestButtons({ matched }: StageMatch): { tick: number; buttons: MeasuredButton[] } | undefined {
  const tick = getEarliestTick(getButtonInputs(matched).map((input) => input.tick))
  return tick === undefined ? undefined : { tick, buttons: measureButtons(matched, [tick]) }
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

function checkCancelEnd(stage: StageMatch, { activeFrames, maxFrames }: CancelledMove, { player }: MatchContext): ConstraintResult {
  const lead = getButtonLead(stage)
  if (!lead) return { ok: true }
  const { frames, startTick, directionTick } = lead
  const buttons = getPresses(stage.matched).map(({ button }) => button)
  const staysHeld = player.inputHistory.every(({ tick, held }) => (
    tick < startTick || tick > directionTick || buttons.every((button) => held.includes(button))
  ))
  const allowedFrames = staysHeld ? maxFrames : activeFrames
  return frames <= allowedFrames ? { ok: true } : { ok: false, actual: directionTick - startTick, allowed: allowedFrames - INPUT_EDGE_FRAMES, span: toTickSpan(directionTick) }
}

function getChargeEndTick({ matched }: StageMatch): number | undefined {
  return matched.flatMap((entry) => (
    entry.kind === MATCHED_INPUT_KIND.HOLD && entry.inputKind === MATCHED_INPUT_KIND.DIRECTION && entry.endTick !== undefined ? [entry.endTick] : []
  )).at(-1)
}

export const chargeToButtonConstraint: MatchConstraint = {
  id: SEQUENCE_CHECK.CHARGE_TO_BUTTON,
  appliesTo(command) {
    return command.stages.some(({ chargeToButtonFrames }) => chargeToButtonFrames !== undefined)
  },
  check(candidate) {
    const stage = candidate.stages.at(-1)
    const allowed = candidate.command.stages[candidate.currentStage]?.chargeToButtonFrames
    if (!stage || allowed === undefined) return { ok: true }
    const chargeEndTick = getChargeEndTick(stage)
    const buttonTick = getEarliestButtons(stage)?.tick
    if (chargeEndTick === undefined || buttonTick === undefined) return { ok: true }
    const actual = buttonTick - chargeEndTick
    return actual <= allowed ? { ok: true } : { ok: false, actual, allowed, span: toTickSpan(buttonTick) }
  },
}

export const cancelWindowConstraint: MatchConstraint = {
  id: SEQUENCE_CHECK.CANCEL_WINDOW,
  appliesTo(command) {
    return getCancelledMove(command) !== undefined
  },
  check(candidate, context) {
    const stage = candidate.stages.at(-1)
    const cancelledMove = getCancelledMove(candidate.command, candidate.currentStage)
    return stage && cancelledMove ? checkCancelEnd(stage, cancelledMove, context) : { ok: true }
  },
}

export const buttonWindowConstraint: MatchConstraint = {
  id: SEQUENCE_CHECK.BUTTON_WINDOW,
  appliesTo(command) {
    return command.stages.some((stage) => stage.directions !== undefined && stage.buttons !== undefined)
  },
  check(candidate, context) {
    const stage = candidate.stages.at(-1)
    if (!stage) return { ok: true }
    const definition = candidate.command.stages[candidate.currentStage]
    if (!definition?.directions || !definition.buttons) return { ok: true }
    if (getCancelledMove(candidate.command, candidate.currentStage)) return checkCancelStart(stage)
    const finalDirection = getFinalDirection(stage)
    const earliest = getEarliestButtons(stage)
    if (!finalDirection || !earliest) return { ok: true }
    const difference = earliest.tick - finalDirection.tick
    const lateFrames = earliest.tick - (stage.heldUntilTick ?? finalDirection.tick)
    const lateButtonFrames = definition.lateButtonFrames ?? context.config.lateButtonFrames
    const measured = { inputs: { buttons: earliest.buttons, direction: finalDirection.direction, directionTick: finalDirection.tick }, span: toTickSpan(earliest.tick) }
    if (lateFrames > lateButtonFrames) return { ok: false, actual: lateFrames, allowed: lateButtonFrames, ...measured }
    return difference < MIN_BUTTON_OFFSET_FRAMES
      ? { ok: false, actual: difference, allowed: MIN_BUTTON_OFFSET_FRAMES, ...measured }
      : { ok: true }
  },
}
