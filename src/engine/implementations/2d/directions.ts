import {
  AXIS_NEGATIVE,
  AXIS_POSITIVE,
  SOCD_RESOLUTION,
  type DirectionalAxisInput,
  type DirectionalInputDefinition,
} from '@/engine'
import { STICK_CONTROL } from '../controllers/stick'

export type SignFacing = typeof AXIS_NEGATIVE | typeof AXIS_POSITIVE

export const DIRECTION_AXIS = {
  HORIZONTAL: 'horizontal',
  VERTICAL: 'vertical',
} as const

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
