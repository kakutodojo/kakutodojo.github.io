import { describe, expect, it } from 'vitest'
import { createRandomState, drawInteger } from './random'

const RANGE = { min: 1, max: 1000 }
const SEED = 7
const DRAWS_PER_BATCH = 5

describe('drawInteger', () => {
  it('repeats the same draws from the same seed and from a saved state', () => {
    const state = { randomState: createRandomState(SEED) }
    const draw = () => Array.from({ length: DRAWS_PER_BATCH }, () => drawInteger(state, RANGE))
    const first = draw()
    const saved = state.randomState
    const second = draw()
    expect(second).not.toEqual(first)

    state.randomState = saved
    expect(draw()).toEqual(second)
    state.randomState = createRandomState(SEED)
    expect(draw()).toEqual(first)
  })
})
