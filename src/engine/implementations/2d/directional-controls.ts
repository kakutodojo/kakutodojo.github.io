import { NEUTRAL_INPUT, type Direction } from '@/engine'
import { signedDirectionalInput } from './directional-input/default'
import type { Directional2DAxisInput, Directional2DInputDefinition, SignFacing } from './directions'

const RAW_INPUT_TICK = 0

function isControlAvailable(action: string | null | undefined, { toward, away }: Directional2DAxisInput): boolean {
  return [action, toward, away].some((candidate) => candidate !== undefined && candidate !== null)
}

export function getAvailable2DDirectionalControls(definition: Directional2DInputDefinition): string[] {
  return Object.values(definition).flatMap((axis) => axis ? [
    ...(isControlAvailable(axis.negative, axis) ? [axis.negativeControl] : []),
    ...(isControlAvailable(axis.positive, axis) ? [axis.positiveControl] : []),
  ] : [])
}

// Press order breaks ties between opposite directions.
export function resolveRaw2DDirection(held: readonly string[], definition: Directional2DInputDefinition, facing: SignFacing): Direction {
  const input = { ...NEUTRAL_INPUT, directionalButtons: { held: [...held], pressed: [...held], released: [] } }
  return signedDirectionalInput(input, { facing }, definition, RAW_INPUT_TICK).direction
}
