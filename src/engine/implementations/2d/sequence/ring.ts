import { HALF_RING, RELATIVE_STEP_RING } from './samples'

export const CLOCKWISE = 1
export const COUNTER_CLOCKWISE = -1
export const CARDINALS_PER_ROTATION = 4
export const RING_STEPS_PER_CARDINAL = RELATIVE_STEP_RING.length / CARDINALS_PER_ROTATION

export function getSignedRingDelta(from: number, to: number): number {
  const delta = (to - from + RELATIVE_STEP_RING.length) % RELATIVE_STEP_RING.length
  return delta <= HALF_RING ? delta : delta - RELATIVE_STEP_RING.length
}

export function countCardinals(firstPosition: number, progress: number): number {
  return Math.floor((firstPosition + progress) / RING_STEPS_PER_CARDINAL) - Math.ceil(firstPosition / RING_STEPS_PER_CARDINAL) + 1
}
