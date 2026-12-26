import { describe, expect, it } from 'vitest'
import {
  AXIS_NEGATIVE,
  AXIS_NEUTRAL,
  AXIS_POSITIVE,
  createPlayerState,
  hasInputActivity,
  INPUT_EDGE_KIND,
  INPUT_EDGE_SOURCE,
  isNeutralDirection,
  sameDirection,
  updateInput,
  type AxisDirection,
  type InputHistorySample,
  type InputSourceHold,
  type PlayerInputFrame,
} from './index'

const AXIS_A = 'a'
const AXIS_B = 'b'
const PLAYER_ID = 'player'
const PLAYER_FACING = 'north'
const LIGHT_PUNCH = 'LP'
const MEDIUM_PUNCH = 'MP'
const LIGHT_KICK = 'LK'

function frame(
  x: AxisDirection,
  y: AxisDirection,
  pressed: string[] = [],
  held: string[] = pressed,
  released: string[] = [],
): PlayerInputFrame {
  return {
    direction: { [AXIS_A]: x, [AXIS_B]: y },
    pressed,
    held,
    released,
  }
}

describe('input tracking', () => {
  it('creates an empty player state with generic facing', () => {
    const player = createPlayerState(PLAYER_ID, PLAYER_FACING)
    expect(player.id).toBe(PLAYER_ID)
    expect(player.facing).toBe(PLAYER_FACING)
    expect(player.buttonHoldStartTicks).toEqual({})
    expect(player.axisHoldStartTicks).toEqual({})
    expect(player.inputHistory).toEqual([])
    expect(player.inputRuns).toEqual([])
  })

  it('records history samples including facing, released and held buttons, and clones input snapshots', () => {
    const player = createPlayerState(PLAYER_ID, PLAYER_FACING)
    const sampleTick = 10
    const source = frame(AXIS_POSITIVE, AXIS_NEUTRAL, [LIGHT_PUNCH], [LIGHT_PUNCH], [LIGHT_KICK])

    updateInput(player, source, sampleTick)
    source.pressed.push('HP')
    source.released.push('MK')
    source.direction[AXIS_A] = AXIS_NEGATIVE

    expect(player.inputHistory).toEqual([
      {
        tick: sampleTick,
        direction: { [AXIS_A]: AXIS_POSITIVE, [AXIS_B]: AXIS_NEUTRAL },
        pressed: [LIGHT_PUNCH],
        held: [LIGHT_PUNCH],
        released: [LIGHT_KICK],
        facing: PLAYER_FACING,
        directionalButtons: undefined,
        directionalActions: undefined,
      },
    ])
  })

  it('keeps the recorded holds of a sample apart from their source', () => {
    const player = createPlayerState(PLAYER_ID, PLAYER_FACING)
    const bound = { input: LIGHT_PUNCH, inputKind: INPUT_EDGE_KIND.BUTTON }
    const hold: InputSourceHold = { sourceId: 'KeyT', source: INPUT_EDGE_SOURCE.EVENT, startMs: 4, inputs: [bound] }
    updateInput(player, { ...frame(AXIS_NEUTRAL, AXIS_NEUTRAL), timing: { sampledTick: 1, sampledAtMs: 16, edges: [], sourceHolds: [hold] } }, 1)
    hold.endMs = 20
    bound.input = MEDIUM_PUNCH
    const recorded = [{ sourceId: 'KeyT', source: INPUT_EDGE_SOURCE.EVENT, startMs: 4, inputs: [{ input: LIGHT_PUNCH, inputKind: INPUT_EDGE_KIND.BUTTON }] }]
    expect(player.lastInput.timing?.sourceHolds).toEqual(recorded)
    expect(player.inputHistory[0]?.timing?.sourceHolds).toEqual(recorded)
  })

  it('writes the facing at each tick onto its sample', () => {
    const player = createPlayerState(PLAYER_ID, AXIS_POSITIVE)

    updateInput(player, frame(AXIS_POSITIVE, AXIS_NEUTRAL), 1)
    player.facing = AXIS_NEGATIVE
    updateInput(player, frame(AXIS_POSITIVE, AXIS_NEUTRAL), 2)

    expect(player.inputHistory.map((sample) => sample.facing)).toEqual([AXIS_POSITIVE, AXIS_NEGATIVE])
  })

  it('treats directions, presses, releases, and held buttons as activity', () => {
    const neutral: InputHistorySample = { ...frame(AXIS_NEUTRAL, AXIS_NEUTRAL, [], [], []), tick: 1, facing: PLAYER_FACING }
    expect(hasInputActivity({ ...neutral, direction: {} })).toBe(false)
    expect(hasInputActivity({ ...neutral, direction: { [AXIS_A]: AXIS_POSITIVE } })).toBe(true)
    expect(hasInputActivity({ ...neutral, pressed: [LIGHT_PUNCH] })).toBe(true)
    expect(hasInputActivity({ ...neutral, released: [LIGHT_PUNCH] })).toBe(true)
    expect(hasInputActivity({ ...neutral, held: [LIGHT_PUNCH] })).toBe(true)
  })

  it('normalizes neutral axis handling for direction comparison', () => {
    expect(isNeutralDirection({})).toBe(true)
    expect(isNeutralDirection({ [AXIS_A]: AXIS_NEUTRAL })).toBe(true)
    expect(isNeutralDirection({ [AXIS_A]: AXIS_POSITIVE })).toBe(false)
    expect(sameDirection({ [AXIS_A]: AXIS_NEUTRAL }, {})).toBe(true)
    expect(sameDirection({ [AXIS_A]: AXIS_POSITIVE }, { [AXIS_A]: AXIS_NEGATIVE })).toBe(false)
    expect(sameDirection({}, { [AXIS_A]: AXIS_POSITIVE })).toBe(false)
  })

  it('coalesces consecutive identical direction and held states into runs', () => {
    const player = createPlayerState(PLAYER_ID, PLAYER_FACING)

    updateInput(player, frame(AXIS_NEUTRAL, AXIS_NEGATIVE, [], []), 1)
    updateInput(player, frame(AXIS_NEUTRAL, AXIS_NEGATIVE, [], []), 2)
    updateInput(player, frame(AXIS_POSITIVE, AXIS_NEGATIVE, [], []), 3)

    expect(player.inputRuns).toEqual([
      { direction: { [AXIS_A]: AXIS_NEUTRAL, [AXIS_B]: AXIS_NEGATIVE }, held: [], startTick: 1, frames: 2 },
      { direction: { [AXIS_A]: AXIS_POSITIVE, [AXIS_B]: AXIS_NEGATIVE }, held: [], startTick: 3, frames: 1 },
    ])
  })

  it('treats held buttons as a set when coalescing runs', () => {
    const player = createPlayerState(PLAYER_ID, PLAYER_FACING)

    updateInput(player, frame(AXIS_POSITIVE, AXIS_NEUTRAL, [], [LIGHT_PUNCH, MEDIUM_PUNCH]), 1)
    updateInput(player, frame(AXIS_POSITIVE, AXIS_NEUTRAL, [], [MEDIUM_PUNCH, LIGHT_PUNCH]), 2)

    expect(player.inputRuns).toEqual([
      { direction: { [AXIS_A]: AXIS_POSITIVE, [AXIS_B]: AXIS_NEUTRAL }, held: [LIGHT_PUNCH, MEDIUM_PUNCH], startTick: 1, frames: 2 },
    ])
  })

  it('sets and clears hold-start ticks for buttons and axes', () => {
    const player = createPlayerState(PLAYER_ID, PLAYER_FACING)

    updateInput(player, frame(AXIS_POSITIVE, AXIS_NEUTRAL, [LIGHT_PUNCH], [LIGHT_PUNCH]), 1)
    expect(player.buttonHoldStartTicks).toEqual({ [LIGHT_PUNCH]: 1 })
    expect(player.axisHoldStartTicks).toEqual({ [AXIS_A]: 1 })

    updateInput(player, frame(AXIS_POSITIVE, AXIS_NEGATIVE, [], [LIGHT_PUNCH]), 2)
    expect(player.buttonHoldStartTicks).toEqual({ [LIGHT_PUNCH]: 1 })
    expect(player.axisHoldStartTicks).toEqual({ [AXIS_A]: 1, [AXIS_B]: 2 })

    updateInput(player, frame(AXIS_NEGATIVE, AXIS_NEGATIVE, [], [LIGHT_PUNCH]), 3)
    expect(player.buttonHoldStartTicks).toEqual({ [LIGHT_PUNCH]: 1 })
    expect(player.axisHoldStartTicks).toEqual({ [AXIS_A]: 3, [AXIS_B]: 2 })

    updateInput(player, frame(AXIS_NEUTRAL, AXIS_NEGATIVE, [], [], [LIGHT_PUNCH]), 4)
    expect(player.buttonHoldStartTicks).toEqual({})
    expect(player.axisHoldStartTicks).toEqual({ [AXIS_B]: 2 })

    updateInput(player, frame(AXIS_NEUTRAL, AXIS_NEUTRAL, [LIGHT_PUNCH], [LIGHT_PUNCH]), 5)
    expect(player.buttonHoldStartTicks).toEqual({ [LIGHT_PUNCH]: 5 })
    expect(player.axisHoldStartTicks).toEqual({})
  })

  it('starts a button hold tick from held state even without a press', () => {
    const player = createPlayerState(PLAYER_ID, PLAYER_FACING)

    updateInput(player, frame(AXIS_NEUTRAL, AXIS_NEUTRAL, [], [LIGHT_PUNCH]), 1)
    expect(player.buttonHoldStartTicks).toEqual({ [LIGHT_PUNCH]: 1 })

    updateInput(player, frame(AXIS_NEUTRAL, AXIS_NEUTRAL, [], [LIGHT_PUNCH]), 2)
    expect(player.buttonHoldStartTicks).toEqual({ [LIGHT_PUNCH]: 1 })

    updateInput(player, frame(AXIS_NEUTRAL, AXIS_NEUTRAL, [], []), 3)
    expect(player.buttonHoldStartTicks).toEqual({})
  })

  it('keeps hold-start ticks and reports full hold length beyond the history limit', () => {
    const player = createPlayerState(PLAYER_ID, PLAYER_FACING)
    const historyLimit = 2
    const holdStartTick = 1
    const lastTick = 5

    updateInput(player, frame(AXIS_NEUTRAL, AXIS_NEGATIVE, [LIGHT_PUNCH], [LIGHT_PUNCH]), holdStartTick, historyLimit)
    for (let tick = holdStartTick + 1; tick <= lastTick; tick += 1) {
      updateInput(player, frame(AXIS_NEUTRAL, AXIS_NEGATIVE, [], [LIGHT_PUNCH]), tick, historyLimit)
    }

    expect(player.inputHistory.map((sample) => sample.tick)).toEqual([4, lastTick])
    expect(player.buttonHoldStartTicks[LIGHT_PUNCH]).toBe(holdStartTick)
    expect(player.axisHoldStartTicks[AXIS_B]).toBe(holdStartTick)
    expect(lastTick - player.buttonHoldStartTicks[LIGHT_PUNCH]! + 1).toBe(5)
    expect(lastTick - player.axisHoldStartTicks[AXIS_B]! + 1).toBe(5)
  })

  it('trims history and run lists to the configured limits', () => {
    const player = createPlayerState(PLAYER_ID, PLAYER_FACING)

    const historyLimit = 2
    const runHistoryLimit = 2

    updateInput(player, frame(AXIS_NEUTRAL, AXIS_NEGATIVE), 1, historyLimit, runHistoryLimit)
    updateInput(player, frame(AXIS_POSITIVE, AXIS_NEGATIVE), 2, historyLimit, runHistoryLimit)
    updateInput(player, frame(AXIS_POSITIVE, AXIS_NEUTRAL), 3, historyLimit, runHistoryLimit)

    expect(player.inputHistory.map((sample) => sample.tick)).toEqual([2, 3])
    expect(player.inputRuns.map((run) => run.startTick)).toEqual([2, 3])
  })
})
