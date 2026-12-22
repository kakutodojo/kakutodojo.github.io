import { getButtonInput, getPresses, MATCHED_INPUT_KIND, type MatchedInput } from '@/engine'
import { SEQUENCE_CHECK } from '../checks'
import { getButtonLead, getCancelledMove } from '../features/cancelled-move'
import { LENIENCY } from '../leniency'
import { INPUT_EDGE_FRAMES, type CancelledMove } from '../command'
import type { ConstraintResult, MatchConstraint, MatchContext, StageMatch } from '../types'

function getDirectionTick(entry: MatchedInput): number | undefined {
  if (entry.kind === MATCHED_INPUT_KIND.DIRECTION) return entry.tick
  if (entry.kind === MATCHED_INPUT_KIND.HOLD && entry.inputKind === MATCHED_INPUT_KIND.DIRECTION) return entry.endTick ?? entry.startTick
  return undefined
}

function collectTicks(stage: StageMatch, getTick: (entry: MatchedInput) => number | undefined): number[] {
  return stage.matched.flatMap((entry) => {
    const tick = getTick(entry)
    return tick === undefined ? [] : [tick]
  })
}

function getFinalDirectionTick(stage: StageMatch): number | undefined {
  const ticks = collectTicks(stage, getDirectionTick)
  return ticks.length > 0 ? Math.max(...ticks) : undefined
}

function getButtonTick(stage: StageMatch): number | undefined {
  const ticks = collectTicks(stage, (entry) => getButtonInput(entry)?.tick)
  return ticks.length > 0 ? Math.min(...ticks) : undefined
}

function checkCancelStart(stage: StageMatch): ConstraintResult {
  const lead = getButtonLead(stage)
  if (!lead) return { ok: false, actual: 0, allowed: INPUT_EDGE_FRAMES }
  return lead.frames < INPUT_EDGE_FRAMES ? { ok: false, actual: INPUT_EDGE_FRAMES - lead.frames, allowed: 0 } : { ok: true }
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
  return frames <= allowedFrames ? { ok: true } : { ok: false, actual: directionTick - startTick, allowed: allowedFrames - INPUT_EDGE_FRAMES }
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
    const buttonTick = getButtonTick(stage)
    if (chargeEndTick === undefined || buttonTick === undefined) return { ok: true }
    const actual = buttonTick - chargeEndTick
    return actual <= allowed ? { ok: true } : { ok: false, actual, allowed }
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
    const directionTick = getFinalDirectionTick(stage)
    const buttonTick = getButtonTick(stage)
    if (directionTick === undefined || buttonTick === undefined) return { ok: true }
    const difference = buttonTick - directionTick
    const lateFrames = buttonTick - (stage.heldUntilTick ?? directionTick)
    const { earlyButtonFrames } = context.config
    const lateButtonFrames = definition.lateButtonFrames ?? context.config.lateButtonFrames
    if (lateFrames > lateButtonFrames) return { ok: false, actual: lateFrames, allowed: lateButtonFrames }
    if (difference >= 0) return { ok: true }
    if (-difference > earlyButtonFrames) return { ok: false, actual: difference, allowed: 0 - earlyButtonFrames }
    return { ok: true, leniencies: [LENIENCY.EARLY_BUTTON] }
  },
}
