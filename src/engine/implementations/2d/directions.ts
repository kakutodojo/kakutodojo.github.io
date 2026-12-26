import {
  AXIS_NEGATIVE,
  AXIS_NEUTRAL,
  AXIS_POSITIVE,
  SOCD_RESOLUTION,
  type AxisDirection,
  type DirectionalAxisInput,
  type DirectionalInputDefinition,
} from '@/engine'
import { STICK_CONTROL } from '../controllers/stick'

export type SignFacing = typeof AXIS_NEGATIVE | typeof AXIS_POSITIVE

export const DIRECTION_AXIS = {
  HORIZONTAL: 'horizontal',
  VERTICAL: 'vertical',
} as const

export const DIRECTION_STEP = {
  NEUTRAL: 'neutral',
  UP: 'up',
  DOWN: 'down',
  FORWARD: 'forward',
  BACK: 'back',
  UP_FORWARD: 'up-forward',
  UP_BACK: 'up-back',
  DOWN_FORWARD: 'down-forward',
  DOWN_BACK: 'down-back',
} as const

export type DirectionStep = typeof DIRECTION_STEP[keyof typeof DIRECTION_STEP]

export const NEUTRAL_NUMPAD_DIRECTION = '5'

export const NUMPAD_DIRECTION_STEPS: ReadonlyMap<string, DirectionStep> = new Map([
  ['1', DIRECTION_STEP.DOWN_BACK],
  ['2', DIRECTION_STEP.DOWN],
  ['3', DIRECTION_STEP.DOWN_FORWARD],
  ['4', DIRECTION_STEP.BACK],
  [NEUTRAL_NUMPAD_DIRECTION, DIRECTION_STEP.NEUTRAL],
  ['6', DIRECTION_STEP.FORWARD],
  ['7', DIRECTION_STEP.UP_BACK],
  ['8', DIRECTION_STEP.UP],
  ['9', DIRECTION_STEP.UP_FORWARD],
])

export const NUMPAD_DIRECTION_BY_STEP: ReadonlyMap<string, string> = new Map(
  [...NUMPAD_DIRECTION_STEPS].map(([digit, step]) => [step, digit]),
)

export const DIRECTION_STEP_VECTOR: Readonly<Record<DirectionStep, { x: AxisDirection; y: AxisDirection }>> = {
  [DIRECTION_STEP.DOWN_BACK]: { x: AXIS_NEGATIVE, y: AXIS_NEGATIVE },
  [DIRECTION_STEP.DOWN]: { x: AXIS_NEUTRAL, y: AXIS_NEGATIVE },
  [DIRECTION_STEP.DOWN_FORWARD]: { x: AXIS_POSITIVE, y: AXIS_NEGATIVE },
  [DIRECTION_STEP.BACK]: { x: AXIS_NEGATIVE, y: AXIS_NEUTRAL },
  [DIRECTION_STEP.NEUTRAL]: { x: AXIS_NEUTRAL, y: AXIS_NEUTRAL },
  [DIRECTION_STEP.FORWARD]: { x: AXIS_POSITIVE, y: AXIS_NEUTRAL },
  [DIRECTION_STEP.UP_BACK]: { x: AXIS_NEGATIVE, y: AXIS_POSITIVE },
  [DIRECTION_STEP.UP]: { x: AXIS_NEUTRAL, y: AXIS_POSITIVE },
  [DIRECTION_STEP.UP_FORWARD]: { x: AXIS_POSITIVE, y: AXIS_POSITIVE },
}

export const SOCD_2D_RESOLUTION = {
  ...SOCD_RESOLUTION,
  TOWARD: 'toward',
  AWAY: 'away',
} as const

export type Socd2DResolution = typeof SOCD_2D_RESOLUTION[keyof typeof SOCD_2D_RESOLUTION]

export type Directional2DAxisInput = DirectionalAxisInput<Socd2DResolution> & {
  toward?: string | null
  away?: string | null
}

export type Directional2DInputDefinition = DirectionalInputDefinition<Directional2DAxisInput>

export const DEFAULT_2D_DIRECTIONAL_INPUT: Directional2DInputDefinition = {
  [DIRECTION_AXIS.HORIZONTAL]: {
    positiveControl: STICK_CONTROL.RIGHT,
    negativeControl: STICK_CONTROL.LEFT,
    positive: STICK_CONTROL.RIGHT,
    negative: STICK_CONTROL.LEFT,
    socd: SOCD_2D_RESOLUTION.NEUTRAL,
  },
  [DIRECTION_AXIS.VERTICAL]: {
    positiveControl: STICK_CONTROL.UP,
    negativeControl: STICK_CONTROL.DOWN,
    positive: STICK_CONTROL.UP,
    negative: STICK_CONTROL.DOWN,
    socd: SOCD_2D_RESOLUTION.NEUTRAL,
  },
}
