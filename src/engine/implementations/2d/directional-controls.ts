import { NEUTRAL_INPUT, type Direction } from '@/engine'
import { signedDirectionalInput } from './directional-input/default'
import type { Directional2DInputDefinition, SignFacing } from './directions'

const RAW_INPUT_TICK = 0

// Press order breaks ties between opposite directions.
export function resolveRaw2DDirection(held: readonly string[], definition: Directional2DInputDefinition, facing: SignFacing): Direction {
  const input = { ...NEUTRAL_INPUT, directionalButtons: { held: [...held], pressed: [...held], released: [] } }
  return signedDirectionalInput(input, { facing }, definition, RAW_INPUT_TICK).direction
}
