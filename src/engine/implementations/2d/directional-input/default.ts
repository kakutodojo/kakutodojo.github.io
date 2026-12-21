import {
  AXIS_NEGATIVE,
  AXIS_NEUTRAL,
  AXIS_POSITIVE,
  DEFAULT_EXTENSION_ID,
  type AxisDirection,
  type Direction,
  type DirectionalButtonState,
  type DirectionalInputStrategy,
  type ExtensionRegistry,
  type PlayerInputFrame,
  type PlayerState,
  resolveSocdConflict,
} from '@/engine'
import {
  SOCD_2D_RESOLUTION,
  type Directional2DAxisInput,
  type Directional2DInputDefinition,
  type SignFacing,
} from '../directions'

type SignedDirectionalPlayer = Pick<PlayerState<SignFacing>, 'facing' | 'directionalButtonOrder'>
const UNKNOWN_PRESS_ORDER = { tick: 0, index: 0 }

function getRawButtons(input: PlayerInputFrame, definition: Directional2DInputDefinition): DirectionalButtonState {
  if (input.directionalButtons) return input.directionalButtons
  const held: string[] = []
  for (const [axisId, axis] of Object.entries(definition)) {
    if (!axis) continue
    const value = input.direction[axisId]
    if (value === AXIS_POSITIVE) held.push(axis.positiveControl)
    else if (value === AXIS_NEGATIVE) held.push(axis.negativeControl)
  }
  return { held, pressed: [], released: [] }
}

function updateButtonOrder(player: SignedDirectionalPlayer, buttons: DirectionalButtonState, tick: number) {
  const order = player.directionalButtonOrder ?? (player.directionalButtonOrder = {})
  for (const button of buttons.released) delete order[button]
  for (const [index, button] of buttons.pressed.entries()) order[button] = { tick, index }
}

function comparePressOrder(first: typeof UNKNOWN_PRESS_ORDER | undefined, second: typeof UNKNOWN_PRESS_ORDER | undefined): number {
  const firstTick = first?.tick ?? UNKNOWN_PRESS_ORDER.tick
  const secondTick = second?.tick ?? UNKNOWN_PRESS_ORDER.tick
  if (firstTick !== secondTick) return firstTick - secondTick
  return (first?.index ?? UNKNOWN_PRESS_ORDER.index) - (second?.index ?? UNKNOWN_PRESS_ORDER.index)
}

function resolveAxisDirection(
  axis: Directional2DAxisInput,
  buttons: DirectionalButtonState,
  player: SignedDirectionalPlayer,
): AxisDirection {
  const negative = buttons.held.includes(axis.negativeControl)
  const positive = buttons.held.includes(axis.positiveControl)
  if (negative !== positive) return negative ? AXIS_NEGATIVE : AXIS_POSITIVE
  if (!negative) return AXIS_NEUTRAL
  if (axis.socd === SOCD_2D_RESOLUTION.TOWARD) return player.facing
  if (axis.socd === SOCD_2D_RESOLUTION.AWAY) return player.facing === AXIS_POSITIVE ? AXIS_NEGATIVE : AXIS_POSITIVE
  const order = player.directionalButtonOrder ?? {}
  const pressOrder = buttons.held
    .filter((button) => button === axis.negativeControl || button === axis.positiveControl)
    .sort((firstButton, secondButton) => comparePressOrder(order[firstButton], order[secondButton]))
  return resolveSocdConflict(axis, pressOrder[0], pressOrder.at(-1))
}

function resolveAxisActions(buttons: DirectionalButtonState, facing: SignFacing, axis: Directional2DAxisInput) {
  const actions = new Set<string>()
  for (const button of buttons.held) {
    if (button !== axis.positiveControl && button !== axis.negativeControl) continue
    const sign = button === axis.positiveControl ? AXIS_POSITIVE : AXIS_NEGATIVE
    if (sign === AXIS_POSITIVE && axis.positive) actions.add(axis.positive)
    if (sign === AXIS_NEGATIVE && axis.negative) actions.add(axis.negative)
    if (sign === facing && axis.toward) actions.add(axis.toward)
    if (sign === -facing && axis.away) actions.add(axis.away)
  }
  return [...actions]
}

export const signedDirectionalInput: DirectionalInputStrategy<SignedDirectionalPlayer, Directional2DInputDefinition> = (
  input,
  player,
  definition,
  tick,
) => {
  const buttons = getRawButtons(input, definition)
  updateButtonOrder(player, buttons, tick)
  const direction: Direction = {}
  const directionalActions: string[] = []
  for (const [axisId, axis] of Object.entries(definition)) {
    if (!axis) continue
    direction[axisId] = resolveAxisDirection(axis, buttons, player)
    directionalActions.push(...resolveAxisActions(buttons, player.facing, axis))
  }
  return { direction, directionalButtons: buttons, directionalActions }
}

export function registerSignedDirectionalInput(
  registry: ExtensionRegistry<DirectionalInputStrategy<SignedDirectionalPlayer, Directional2DInputDefinition>>,
) {
  registry.register(DEFAULT_EXTENSION_ID, signedDirectionalInput)
}
