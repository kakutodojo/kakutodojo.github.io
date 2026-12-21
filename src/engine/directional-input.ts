import {
  AXIS_NEGATIVE,
  AXIS_NEUTRAL,
  AXIS_POSITIVE,
  type AxisDirection,
  type DirectionalAxisInput,
  type DirectionalInputDefinition,
  type PlayerInputFrame,
  type PlayerState,
} from './types'
import { SOCD_RESOLUTION } from './directions'

export type DirectionalInputStrategy<
  TPlayer extends Pick<PlayerState<unknown>, 'facing' | 'directionalButtonOrder'> = PlayerState,
  TDefinition = DirectionalInputDefinition,
> = (
  input: PlayerInputFrame,
  player: TPlayer,
  definition: TDefinition,
  tick: number,
) => Pick<PlayerInputFrame, 'direction' | 'directionalButtons' | 'directionalActions'>

export function resolveSocdConflict(
  axis: Pick<DirectionalAxisInput<string>, 'socd' | 'negativeControl'>,
  firstPressed: string | undefined,
  lastPressed: string | undefined,
): AxisDirection {
  switch (axis.socd ?? SOCD_RESOLUTION.NEUTRAL) {
    case SOCD_RESOLUTION.POSITIVE:
      return AXIS_POSITIVE
    case SOCD_RESOLUTION.NEGATIVE:
      return AXIS_NEGATIVE
    case SOCD_RESOLUTION.FIRST:
      return firstPressed === axis.negativeControl ? AXIS_NEGATIVE : AXIS_POSITIVE
    case SOCD_RESOLUTION.LAST:
      return lastPressed === axis.negativeControl ? AXIS_NEGATIVE : AXIS_POSITIVE
    default:
      return AXIS_NEUTRAL
  }
}
