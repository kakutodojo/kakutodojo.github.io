import { describe, expect, it } from 'vitest'
import { createEddieinputParser, type DirectionNotation } from './eddieinput'
import { getHoldPairs } from './eddieinput-holds'

const NOTATION: DirectionNotation = {
  neutral: '5',
  directions: [
    { id: '1', label: 'Down-back', symbol: '↙', mirror: '3' },
    { id: '4', label: 'Back', symbol: '←', mirror: '6' },
    { id: '5', label: 'Neutral', symbol: '○', mirror: '5' },
    { id: '6', label: 'Forward', symbol: '→', mirror: '4' },
  ],
}

function getSteps(source: string) {
  return createEddieinputParser(['LP', 'HP'], {}, NOTATION).parse(source).steps
}

describe('hold pairs', () => {
  it('pairs a hold with its release when another input happens between them', () => {
    const pairs = getHoldPairs(getSteps('[1] W20 LP W25 ]1['))

    expect(pairs).toEqual([
      { hold: 0, release: 4, ref: { kind: 'direction', id: '1' } },
    ])
  })

  it('does not pair a release that immediately follows its hold', () => {
    expect(getHoldPairs(getSteps('[1] W45 ]1[ 6+HP'))).toEqual([])
  })

  it('pairs each held input independently', () => {
    const pairs = getHoldPairs(getSteps('[4]+[LP] W45 ]4[ 6+HP W10 ]LP['))

    expect(pairs).toEqual([
      { hold: 0, release: 5, ref: { kind: 'action', id: 'LP' } },
    ])
  })

  it('keeps an unreleased hold out of the pair list', () => {
    expect(getHoldPairs(getSteps('[1] W20 LP'))).toEqual([])
  })
})
