import { AXIS_POSITIVE, type Direction } from '@/engine'
import { NEUTRAL_NUMPAD_DIRECTION, NUMPAD_DIRECTION_BY_STEP, type SignFacing } from '@/engine/implementations/2d/directions'
import { getDirectionStep } from '@/engine/implementations/2d/sequence/samples'
import type { DirectionNotation } from '@/lib/eddieinput'

export function getNumpadDirection(direction: Direction, facing: SignFacing): string {
  return NUMPAD_DIRECTION_BY_STEP.get(getDirectionStep(direction, facing)) ?? NEUTRAL_NUMPAD_DIRECTION
}

export function getDirectionDisplay(direction: Direction, facing: SignFacing, { directions }: DirectionNotation) {
  const screenDirection = getNumpadDirection(direction, AXIS_POSITIVE)
  const relativeDirection = getNumpadDirection(direction, facing)
  return {
    symbol: directions.find(({ id }) => id === screenDirection)?.symbol ?? screenDirection,
    label: directions.find(({ id }) => id === relativeDirection)?.label ?? relativeDirection,
  }
}
