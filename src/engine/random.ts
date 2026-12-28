import { uniformInt } from 'pure-rand/distribution/uniformInt'
import { xoroshiro128plus, xoroshiro128plusFromState } from 'pure-rand/generator/xoroshiro128plus'
import type { SessionState } from './types'

export function createRandomState(seed: number): SessionState['randomState'] {
  return xoroshiro128plus(seed).getState()
}

export function drawInteger(state: Pick<SessionState, 'randomState'>, { min, max }: { min: number; max: number }): number {
  const generator = xoroshiro128plusFromState(state.randomState)
  const value = uniformInt(generator, min, max)
  state.randomState = generator.getState()
  return value
}
