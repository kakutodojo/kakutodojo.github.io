import { expect, it } from 'vitest'
import { judgeMoves } from './input-exercise-moves'

it('does not excuse a move that reports no inputs', () => {
  const command = { commandId: 'other', tick: 1, matched: [] }
  const exercise = { goalCommandId: '[P]', expectedStages: [{ commandIds: [], heldButtons: ['P'], passingIds: [] }], trackingMoveIds: [] }
  expect(judgeMoves([command], exercise)).toEqual({ verdict: { success: false, command } })
})
