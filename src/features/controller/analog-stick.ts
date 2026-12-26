import { AXIS_NEGATIVE, AXIS_NEUTRAL, AXIS_POSITIVE, type AxisDirection } from '@/engine'
import { STICK_CONTROL } from '@/engine/implementations/controllers/stick'

const ENGAGE_THRESHOLD = 0.55
const RELEASE_THRESHOLD = 0.4
// Eight equal sectors, as wide on a round gate as on a square one.
const DIRECTION_COUNT = 8
const SECTOR_EDGE = Math.PI / DIRECTION_COUNT
const RELEASE_EDGE_RATIO = 0.8
const ENGAGE_SHARE = Math.sin(SECTOR_EDGE)
const RELEASE_SHARE = Math.sin(SECTOR_EDGE * RELEASE_EDGE_RATIO)

type AnalogStick = { x: AxisDirection; y: AxisDirection }

export const CENTERED_STICK: AnalogStick = { x: AXIS_NEUTRAL, y: AXIS_NEUTRAL }

function resolveAxis(share: number, current: AxisDirection): AxisDirection {
  const getThreshold = (direction: AxisDirection) => current === direction ? RELEASE_SHARE : ENGAGE_SHARE
  if (share <= -getThreshold(AXIS_NEGATIVE)) return AXIS_NEGATIVE
  return share >= getThreshold(AXIS_POSITIVE) ? AXIS_POSITIVE : AXIS_NEUTRAL
}

export function resolveAnalogStick([x = AXIS_NEUTRAL, y = AXIS_NEUTRAL]: readonly number[], current: AnalogStick): AnalogStick {
  const distance = Math.hypot(x, y)
  const isEngaged = current.x !== AXIS_NEUTRAL || current.y !== AXIS_NEUTRAL
  if (distance < (isEngaged ? RELEASE_THRESHOLD : ENGAGE_THRESHOLD)) return CENTERED_STICK
  return { x: resolveAxis(x / distance, current.x), y: resolveAxis(y / distance, current.y) }
}

// Gamepad Y increases downward.
export function getAnalogControls({ x, y }: AnalogStick): string[] {
  return [
    ...(x === AXIS_NEGATIVE ? [STICK_CONTROL.LEFT] : []),
    ...(x === AXIS_POSITIVE ? [STICK_CONTROL.RIGHT] : []),
    ...(y === AXIS_NEGATIVE ? [STICK_CONTROL.UP] : []),
    ...(y === AXIS_POSITIVE ? [STICK_CONTROL.DOWN] : []),
  ]
}
