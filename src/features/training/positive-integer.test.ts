import { describe, expect, it } from 'vitest'
import { getPositiveInteger } from './positive-integer'

describe('getPositiveInteger', () => {
  it('parses positive integers and clamps invalid values', () => {
    expect(getPositiveInteger('3')).toBe(3)
    expect(getPositiveInteger('0')).toBe(1)
    expect(getPositiveInteger('invalid')).toBe(1)
  })
})
