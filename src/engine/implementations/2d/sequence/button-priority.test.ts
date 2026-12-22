import { describe, expect, it } from 'vitest'
import { BUTTON_EDGE, MATCHED_INPUT_KIND, type MatchedInput } from '@/engine'
import { compareButtonPriority } from './button-priority'

const PRIORITY = [['HP', 'HK'], ['MP', 'MK'], ['LP', 'LK']]

function press(...buttons: string[]): MatchedInput[] {
  return buttons.map((button) => ({ kind: MATCHED_INPUT_KIND.BUTTON, stage: 0, button, trigger: BUTTON_EDGE.PRESS, tick: 1 }))
}

function compare(first: string[], second: string[]) {
  return Math.sign(compareButtonPriority(press(...first), press(...second), PRIORITY))
}

describe('button priority', () => {
  it('puts the stronger button first and lets buttons of one strength tie', () => {
    expect(compare(['HP'], ['LP'])).toBe(-1)
    expect(compare(['LK'], ['MP'])).toBe(1)
    expect(compare(['HP'], ['HK'])).toBe(0)
  })

  it('puts a button that is not listed last', () => {
    expect(compare(['DI'], ['LP'])).toBe(1)
    expect(compare(['DI'], ['DP'])).toBe(0)
  })

  it('compares chords from their strongest button, then by size', () => {
    expect(compare(['LP', 'HP'], ['MP', 'HK'])).toBe(1)
    expect(compare(['HP', 'MP'], ['HP'])).toBe(-1)
    expect(compare(['HP'], ['HP', 'MP'])).toBe(1)
  })

  it('treats all buttons as equal without a priority', () => {
    expect(compareButtonPriority(press('LP'), press('HP'), undefined)).toBe(0)
  })
})
