import { describe, expect, it } from 'vitest'
import { assignGamepad, assignOpenPlayers, fillAssignments, findNewlyPressedGamepad, isSameList, type ConnectedGamepad } from './gamepad-assignments'

const GAMEPADS: ConnectedGamepad[] = [
  { index: 2, label: 'First', buttonCount: 16 },
  { index: 5, label: 'Second', buttonCount: 16 },
  { index: 9, label: 'Third', buttonCount: 16 },
]

describe('fillAssignments', () => {
  it('supports arbitrary player IDs and preserves actual gamepad indices', () => {
    const players = { 'player-a': undefined, 'player-b': undefined, 'player-c': undefined, 'player-d': undefined }
    expect(fillAssignments(players, GAMEPADS)).toEqual({ 'player-a': 2, 'player-b': 5, 'player-c': 9, 'player-d': undefined })
  })

  it('keeps assigned gamepads and gives the others to players without one', () => {
    expect(fillAssignments({ 'player-a': undefined, 'player-b': 2 }, GAMEPADS)).toEqual({ 'player-a': 5, 'player-b': 2 })
  })
})

describe('assignOpenPlayers', () => {
  const [first, second] = GAMEPADS as [ConnectedGamepad, ConnectedGamepad]

  it('gives a player whose gamepad is gone the one that connects', () => {
    expect(assignOpenPlayers({ p1: 2 }, ['p1'], [second])).toEqual({ p1: 5 })
    expect(assignOpenPlayers({ p1: 2 }, ['p1'], [])).toEqual({ p1: 2 })
  })

  it('keeps connected gamepads and the choice of none', () => {
    expect(assignOpenPlayers({ p1: 2 }, ['p1'], [second, first])).toEqual({ p1: 2 })
    expect(assignOpenPlayers({ p1: undefined }, ['p1'], [first])).toEqual({ p1: undefined })
    expect(assignOpenPlayers({}, ['p1'], [first])).toEqual({ p1: 2 })
  })
})

describe('assignGamepad', () => {
  it('takes a gamepad from the player who had it', () => {
    expect(assignGamepad({ p1: 2, p2: 5 }, 'p1', 5)).toEqual({ p1: 5, p2: undefined })
  })

  it('removes only the gamepad of the player who chooses none', () => {
    expect(assignGamepad({ p1: 2, p2: 5 }, 'p1', undefined)).toEqual({ p1: undefined, p2: 5 })
  })
})

describe('isSameList', () => {
  it('compares every gamepad', () => {
    const [first] = GAMEPADS as [ConnectedGamepad]
    expect(isSameList(GAMEPADS, GAMEPADS.map((gamepad) => ({ ...gamepad })))).toBe(true)
    expect(isSameList(GAMEPADS, [first])).toBe(false)
    for (const change of [{ index: 1 }, { label: 'Other' }, { buttonCount: 12 }]) expect(isSameList([first], [{ ...first, ...change }])).toBe(false)
  })
})

describe('findNewlyPressedGamepad', () => {
  it('ignores buttons that were already held', () => {
    const held = new Map([[2, [true, false]], [5, [false, false]]])
    expect(findNewlyPressedGamepad(held, held)).toBeUndefined()
    expect(findNewlyPressedGamepad(held, new Map([[2, [true, false]], [5, [false, true]]]))).toBe(5)
    expect(findNewlyPressedGamepad(held, new Map([[2, [true, true]]]))).toBe(2)
  })

  it('counts a button of a gamepad that has just connected', () => {
    expect(findNewlyPressedGamepad(new Map(), new Map([[0, [true]]]))).toBe(0)
  })
})
