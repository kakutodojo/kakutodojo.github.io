import { toTickSpan } from '@/engine/observers/input-analysis'
import { SEQUENCE_CHECK } from './checks'
import type { StageLimit } from './types'

export function toLimit(limit: Omit<StageLimit, 'tightest'>, tightest: number): StageLimit {
  return { span: toTickSpan(limit.tick), ...limit, tightest }
}

type Turn = { minDirections: number; frames: number; endTick: number }

export function toTurnLimits(maxFrames: number | undefined, { minDirections, frames, endTick }: Turn): StageLimit[] {
  if (maxFrames === undefined) return []
  return [toLimit({ check: SEQUENCE_CHECK.TURN_DURATION, tick: endTick, actual: frames, allowed: maxFrames }, minDirections - 1)]
}
