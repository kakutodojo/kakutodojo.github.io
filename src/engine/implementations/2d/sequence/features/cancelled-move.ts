import { getPresses, isRecord } from '@/engine'
import { INPUT_EDGE_FRAMES, type CancelledMove } from '../command'
import { getDirections } from '../matched-inputs'
import type { CommandFeature, CompiledCommand, StageMatch } from '../types'
import { assertBoundsOrder, readFrames } from '../validation'

const CANCELLED_MOVE_FEATURE_ID = 'cancelled-move'
const CANCELLED_MOVE_LABEL = 'cancelled move'

function isCancelledMove(value: unknown): value is CancelledMove {
  return isRecord(value) && [value.minFrames, value.activeFrames, value.maxFrames].every((frames) => typeof frames === 'number')
}

export function getCancelStage(stages: readonly CompiledCommand['stages'][number][]): number {
  return stages.filter(({ directions, buttons }) => directions !== undefined && buttons !== undefined).at(-1)?.index ?? -1
}

export function getCancelledMove({ featureData, stages }: CompiledCommand, stage?: number): CancelledMove | undefined {
  const move = featureData[CANCELLED_MOVE_FEATURE_ID]
  return isCancelledMove(move) && (stage === undefined || stage === getCancelStage(stages)) ? move : undefined
}

// A chord starts its move on the last press.
export function getButtonLead({ matched }: Pick<StageMatch, 'matched'>): { frames: number; startTick: number; directionTick: number } | undefined {
  const directionTick = getDirections(matched).at(-1)?.startTick
  const presses = getPresses(matched)
  if (directionTick === undefined || presses.length === 0) return undefined
  const startTick = Math.max(...presses.map(({ tick }) => tick))
  return { frames: directionTick - startTick + INPUT_EDGE_FRAMES, startTick, directionTick }
}

export const cancelledMoveFeature: CommandFeature<CancelledMove> = {
  id: CANCELLED_MOVE_FEATURE_ID,
  validate({ id, cancelledMove }, stages) {
    if (cancelledMove === undefined) return undefined
    if (!isRecord(cancelledMove)) throw new Error(`Command “${id}” has an invalid cancelled move.`)
    if (getCancelStage(stages) < 0) throw new Error(`Command “${id}” needs directions with buttons to cancel a move.`)
    const read = (key: keyof CancelledMove) => readFrames(cancelledMove, key, INPUT_EDGE_FRAMES, id, `${CANCELLED_MOVE_LABEL} ${key}`)
    const move = { minFrames: read('minFrames'), activeFrames: read('activeFrames'), maxFrames: read('maxFrames') }
    assertBoundsOrder(move.minFrames, move.activeFrames, id, CANCELLED_MOVE_LABEL)
    assertBoundsOrder(move.activeFrames, move.maxFrames, id, CANCELLED_MOVE_LABEL)
    return move
  },
  measure(command, stage) {
    const move = getCancelledMove(command, stage.matched[0]?.stage)
    const lead = move && getButtonLead(stage)
    return lead ? { cancelledMove: { frames: Math.max(move.minFrames, lead.frames), minFrames: move.minFrames } } : {}
  },
}
