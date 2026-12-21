import { describe, expect, it } from 'vitest'
import {
  AXIS_NEGATIVE,
  AXIS_NEUTRAL,
  AXIS_POSITIVE,
  createExtensionRegistry,
  createPlayerState,
  DEFAULT_EXTENSION_ID,
  type PlayerInputFrame,
} from '@/engine'
import { STICK_CONTROL } from '../../controllers/stick'
import {
  DEFAULT_2D_DIRECTIONAL_INPUT,
  DIRECTION_AXIS,
  SOCD_2D_RESOLUTION,
  type Directional2DInputDefinition,
  type SignFacing,
  type Socd2DResolution,
} from '../directions'
import { registerSignedDirectionalInput, signedDirectionalInput } from './default'

const FIRST_PLAYER_ID = 'p1'
const SECOND_PLAYER_ID = 'p2'

const RELATIVE_ACTION = {
  TOWARD: 'toward',
  AWAY: 'away',
} as const

function horizontalDef(socd: Socd2DResolution): Directional2DInputDefinition {
  return {
    [DIRECTION_AXIS.HORIZONTAL]: {
      positiveControl: STICK_CONTROL.RIGHT,
      negativeControl: STICK_CONTROL.LEFT,
      positive: STICK_CONTROL.RIGHT,
      negative: STICK_CONTROL.LEFT,
      toward: RELATIVE_ACTION.TOWARD,
      away: RELATIVE_ACTION.AWAY,
      socd,
    },
  }
}

function buttonFrame(held: string[], pressed: string[] = [], released: string[] = []): PlayerInputFrame {
  return {
    direction: {},
    directionalButtons: { held, pressed, released },
    held: [],
    pressed: [],
    released: [],
  }
}

describe('signedDirectionalInput', () => {
  it('resolves neutral, positive, and negative SOCD modes', () => {
    const both = buttonFrame([STICK_CONTROL.LEFT, STICK_CONTROL.RIGHT], [STICK_CONTROL.LEFT, STICK_CONTROL.RIGHT])
    expect(signedDirectionalInput(both, createPlayerState(FIRST_PLAYER_ID, AXIS_POSITIVE), horizontalDef(SOCD_2D_RESOLUTION.NEUTRAL), 1).direction)
      .toEqual({ [DIRECTION_AXIS.HORIZONTAL]: AXIS_NEUTRAL })
    expect(signedDirectionalInput(both, createPlayerState(FIRST_PLAYER_ID, AXIS_POSITIVE), horizontalDef(SOCD_2D_RESOLUTION.POSITIVE), 1).direction)
      .toEqual({ [DIRECTION_AXIS.HORIZONTAL]: AXIS_POSITIVE })
    expect(signedDirectionalInput(both, createPlayerState(FIRST_PLAYER_ID, AXIS_POSITIVE), horizontalDef(SOCD_2D_RESOLUTION.NEGATIVE), 1).direction)
      .toEqual({ [DIRECTION_AXIS.HORIZONTAL]: AXIS_NEGATIVE })
  })

  it('resolves toward and away modes relative to player facing', () => {
    const both = buttonFrame([STICK_CONTROL.LEFT, STICK_CONTROL.RIGHT])
    expect(signedDirectionalInput(both, createPlayerState(FIRST_PLAYER_ID, AXIS_POSITIVE), horizontalDef(SOCD_2D_RESOLUTION.TOWARD), 1).direction)
      .toEqual({ [DIRECTION_AXIS.HORIZONTAL]: AXIS_POSITIVE })
    expect(signedDirectionalInput(both, createPlayerState(SECOND_PLAYER_ID, AXIS_NEGATIVE), horizontalDef(SOCD_2D_RESOLUTION.TOWARD), 1).direction)
      .toEqual({ [DIRECTION_AXIS.HORIZONTAL]: AXIS_NEGATIVE })
    expect(signedDirectionalInput(both, createPlayerState(FIRST_PLAYER_ID, AXIS_POSITIVE), horizontalDef(SOCD_2D_RESOLUTION.AWAY), 1).direction)
      .toEqual({ [DIRECTION_AXIS.HORIZONTAL]: AXIS_NEGATIVE })
    expect(signedDirectionalInput(both, createPlayerState(SECOND_PLAYER_ID, AXIS_NEGATIVE), horizontalDef(SOCD_2D_RESOLUTION.AWAY), 1).direction)
      .toEqual({ [DIRECTION_AXIS.HORIZONTAL]: AXIS_POSITIVE })
  })

  it('supports DEFAULT_2D_DIRECTIONAL_INPUT for standard 2-axis stick input', () => {
    const result = signedDirectionalInput(
      buttonFrame([STICK_CONTROL.RIGHT, STICK_CONTROL.DOWN], [STICK_CONTROL.RIGHT, STICK_CONTROL.DOWN]),
      createPlayerState(FIRST_PLAYER_ID, AXIS_POSITIVE),
      DEFAULT_2D_DIRECTIONAL_INPUT,
      1,
    )
    expect(result.direction).toEqual({
      [DIRECTION_AXIS.HORIZONTAL]: AXIS_POSITIVE,
      [DIRECTION_AXIS.VERTICAL]: AXIS_NEGATIVE,
    })
  })

  it('tracks true press order for first and last SOCD across ticks', () => {
    const playerFirst = createPlayerState<SignFacing>(FIRST_PLAYER_ID, AXIS_POSITIVE)
    const defFirst = horizontalDef(SOCD_2D_RESOLUTION.FIRST)
    signedDirectionalInput(buttonFrame([STICK_CONTROL.RIGHT], [STICK_CONTROL.RIGHT]), playerFirst, defFirst, 1)
    const firstResult = signedDirectionalInput(
      buttonFrame([STICK_CONTROL.LEFT, STICK_CONTROL.RIGHT], [STICK_CONTROL.LEFT]),
      playerFirst,
      defFirst,
      2,
    )
    expect(firstResult.direction).toEqual({ [DIRECTION_AXIS.HORIZONTAL]: AXIS_POSITIVE })

    const playerLast = createPlayerState<SignFacing>(FIRST_PLAYER_ID, AXIS_POSITIVE)
    const defLast = horizontalDef(SOCD_2D_RESOLUTION.LAST)
    signedDirectionalInput(buttonFrame([STICK_CONTROL.RIGHT], [STICK_CONTROL.RIGHT]), playerLast, defLast, 1)
    const lastResult = signedDirectionalInput(
      buttonFrame([STICK_CONTROL.LEFT, STICK_CONTROL.RIGHT], [STICK_CONTROL.LEFT]),
      playerLast,
      defLast,
      2,
    )
    expect(lastResult.direction).toEqual({ [DIRECTION_AXIS.HORIZONTAL]: AXIS_NEGATIVE })
  })

  it('counts a button that was let go and pressed again as the newer press', () => {
    const player = createPlayerState<SignFacing>(FIRST_PLAYER_ID, AXIS_POSITIVE)
    const definition = horizontalDef(SOCD_2D_RESOLUTION.LAST)
    const { LEFT, RIGHT } = STICK_CONTROL
    const frames = [
      buttonFrame([RIGHT], [RIGHT]),
      buttonFrame([LEFT, RIGHT], [LEFT]),
      buttonFrame([LEFT], [], [RIGHT]),
      buttonFrame([LEFT, RIGHT], [RIGHT]),
    ]
    const directions = frames.map((frame, index) => signedDirectionalInput(frame, player, definition, index + 1).direction[DIRECTION_AXIS.HORIZONTAL])
    expect(directions).toEqual([AXIS_POSITIVE, AXIS_NEGATIVE, AXIS_NEGATIVE, AXIS_POSITIVE])
  })

  it('treats a button held since before the first frame as the older press', () => {
    const player = createPlayerState<SignFacing>(FIRST_PLAYER_ID, AXIS_POSITIVE)
    const { LEFT, RIGHT } = STICK_CONTROL
    const both = buttonFrame([LEFT, RIGHT], [LEFT])
    expect(signedDirectionalInput(both, player, horizontalDef(SOCD_2D_RESOLUTION.LAST), 1).direction)
      .toEqual({ [DIRECTION_AXIS.HORIZONTAL]: AXIS_NEGATIVE })
    expect(signedDirectionalInput(both, player, horizontalDef(SOCD_2D_RESOLUTION.FIRST), 1).direction)
      .toEqual({ [DIRECTION_AXIS.HORIZONTAL]: AXIS_POSITIVE })
  })

  it('reads the held controls from the direction when a device reports no buttons', () => {
    const definition = { ...DEFAULT_2D_DIRECTIONAL_INPUT, unused: undefined }
    const readHeld = (direction: PlayerInputFrame['direction']) => (
      signedDirectionalInput({ direction, held: [], pressed: [], released: [] }, createPlayerState(FIRST_PLAYER_ID, AXIS_POSITIVE), definition, 1)
    )
    const downForward: PlayerInputFrame['direction'] = { [DIRECTION_AXIS.HORIZONTAL]: AXIS_POSITIVE, [DIRECTION_AXIS.VERTICAL]: AXIS_NEGATIVE }
    expect(readHeld(downForward)).toMatchObject({
      direction: downForward,
      directionalButtons: { held: [STICK_CONTROL.RIGHT, STICK_CONTROL.DOWN], pressed: [], released: [] },
    })
    expect(readHeld({}).directionalButtons?.held).toEqual([])
  })

  it('preserves press ordering when more than 4 directional buttons are pressed on the same tick', () => {
    const multiAxisDef = {
      x: { positiveControl: 'x+', negativeControl: 'x-', socd: SOCD_2D_RESOLUTION.LAST },
      y: { positiveControl: 'y+', negativeControl: 'y-', socd: SOCD_2D_RESOLUTION.LAST },
      z: { positiveControl: 'z+', negativeControl: 'z-', socd: SOCD_2D_RESOLUTION.LAST },
    } satisfies Directional2DInputDefinition
    const { x, y, z } = multiAxisDef
    const player = createPlayerState<SignFacing>(FIRST_PLAYER_ID, AXIS_POSITIVE)
    const pressOrder = [
      x.positiveControl,
      y.positiveControl,
      y.negativeControl,
      z.positiveControl,
      z.negativeControl,
      x.negativeControl,
    ]
    const firstTick = buttonFrame(pressOrder, pressOrder)
    const firstResult = signedDirectionalInput(firstTick, player, multiAxisDef, 1)
    expect(firstResult.direction).toEqual({
      x: AXIS_NEGATIVE,
      y: AXIS_NEGATIVE,
      z: AXIS_NEGATIVE,
    })

    const secondResult = signedDirectionalInput(
      buttonFrame([x.positiveControl, x.negativeControl], [x.positiveControl]),
      player,
      multiAxisDef,
      2,
    )
    expect(secondResult.direction.x).toBe(AXIS_POSITIVE)
  })

  it('emits directional actions including toward/away and registers cleanly', () => {
    const p2 = createPlayerState<SignFacing>(SECOND_PLAYER_ID, AXIS_NEGATIVE)
    const result = signedDirectionalInput(buttonFrame([STICK_CONTROL.LEFT], [STICK_CONTROL.LEFT]), p2, horizontalDef(SOCD_2D_RESOLUTION.NEUTRAL), 1)
    expect(result.directionalActions).toEqual([STICK_CONTROL.LEFT, RELATIVE_ACTION.TOWARD])

    const registry = createExtensionRegistry<typeof signedDirectionalInput>('directional-input')
    registerSignedDirectionalInput(registry)
    expect(registry.require(DEFAULT_EXTENSION_ID)).toBe(signedDirectionalInput)
  })
})
