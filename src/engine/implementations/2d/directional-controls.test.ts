import { describe, expect, it } from 'vitest'
import { AXIS_NEGATIVE, AXIS_NEUTRAL, AXIS_POSITIVE } from '@/engine'
import { STICK_CONTROL } from '../controllers/stick'
import { getAvailable2DDirectionalControls, resolveRaw2DDirection } from './directional-controls'
import { DEFAULT_2D_DIRECTIONAL_INPUT, DIRECTION_AXIS, SOCD_2D_RESOLUTION, type Directional2DInputDefinition, type Socd2DResolution } from './directions'

const { LEFT, RIGHT, UP, DOWN } = STICK_CONTROL

function withHorizontalSocd(socd: Socd2DResolution): Directional2DInputDefinition {
  return {
    ...DEFAULT_2D_DIRECTIONAL_INPUT,
    [DIRECTION_AXIS.HORIZONTAL]: { negativeControl: LEFT, positiveControl: RIGHT, negative: LEFT, positive: RIGHT, socd },
  }
}

describe('getAvailable2DDirectionalControls', () => {
  it('lists every control of the default layout', () => {
    expect(getAvailable2DDirectionalControls(DEFAULT_2D_DIRECTIONAL_INPUT)).toEqual([LEFT, RIGHT, DOWN, UP])
  })

  it('counts toward and away actions for both sides', () => {
    const axis = { negativeControl: LEFT, positiveControl: RIGHT }
    expect(getAvailable2DDirectionalControls({ [DIRECTION_AXIS.HORIZONTAL]: { ...axis, toward: 'walk' } })).toEqual([LEFT, RIGHT])
    expect(getAvailable2DDirectionalControls({ [DIRECTION_AXIS.HORIZONTAL]: { ...axis, away: 'block' } })).toEqual([LEFT, RIGHT])
    expect(getAvailable2DDirectionalControls({ [DIRECTION_AXIS.HORIZONTAL]: { ...axis, positive: 'right' } })).toEqual([RIGHT])
    expect(getAvailable2DDirectionalControls({ [DIRECTION_AXIS.HORIZONTAL]: axis })).toEqual([])
    expect(getAvailable2DDirectionalControls({ [DIRECTION_AXIS.HORIZONTAL]: { ...axis, negative: null, positive: 'right', toward: null } })).toEqual([RIGHT])
  })
})

describe('resolveRaw2DDirection', () => {
  const getHorizontal = (held: string[], socd: Socd2DResolution, facing: typeof AXIS_NEGATIVE | typeof AXIS_POSITIVE = AXIS_POSITIVE) => (
    resolveRaw2DDirection(held, withHorizontalSocd(socd), facing)[DIRECTION_AXIS.HORIZONTAL]
  )

  it('resolves held controls to a direction', () => {
    expect(resolveRaw2DDirection([DOWN, RIGHT], DEFAULT_2D_DIRECTIONAL_INPUT, AXIS_POSITIVE)).toEqual({ horizontal: AXIS_POSITIVE, vertical: AXIS_NEGATIVE })
    expect(resolveRaw2DDirection([], DEFAULT_2D_DIRECTIONAL_INPUT, AXIS_POSITIVE)).toEqual({ horizontal: AXIS_NEUTRAL, vertical: AXIS_NEUTRAL })
  })

  it('supports the facing-aware SOCD modes', () => {
    const both = [LEFT, RIGHT]
    expect(getHorizontal(both, SOCD_2D_RESOLUTION.TOWARD)).toBe(AXIS_POSITIVE)
    expect(getHorizontal(both, SOCD_2D_RESOLUTION.TOWARD, AXIS_NEGATIVE)).toBe(AXIS_NEGATIVE)
    expect(getHorizontal(both, SOCD_2D_RESOLUTION.AWAY)).toBe(AXIS_NEGATIVE)
  })

  it('uses the press order for first and last', () => {
    expect(getHorizontal([LEFT, RIGHT], SOCD_2D_RESOLUTION.FIRST)).toBe(AXIS_NEGATIVE)
    expect(getHorizontal([LEFT, RIGHT], SOCD_2D_RESOLUTION.LAST)).toBe(AXIS_POSITIVE)
    expect(getHorizontal([RIGHT, LEFT], SOCD_2D_RESOLUTION.LAST)).toBe(AXIS_NEGATIVE)
  })
})
