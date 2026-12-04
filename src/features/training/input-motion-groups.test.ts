import { describe, expect, it } from 'vitest'
import { createSchemeEddieinputParser } from './input-actions'
import { getMotionGroups, type MotionGroupMode, type MotionMarker, type MotionToken } from './input-motion-groups'
import { toSchemeId, type InputScheme } from './types'

const SCHEME: InputScheme = {
  id: toSchemeId('test'),
  name: 'Test',
  actions: ['LP', 'MP', 'HP', 'LK', 'MK', 'HK'],
  bindableActions: ['LP', 'MP', 'HP', 'LK', 'MK', 'HK'],
  defaultBindings: { default: {} },
  specialActions: ['FN'],
  directionNotation: {
    neutral: '5',
    directions: [
      { id: '7', label: 'Up-back', symbol: '↖', mirror: '9' },
      { id: '9', label: 'Up-forward', symbol: '↗', mirror: '7' },
      { id: '4', label: 'Back', symbol: '←', mirror: '6' },
      { id: '5', label: 'Neutral', symbol: '○', mirror: '5' },
      { id: '6', label: 'Forward', symbol: '→', mirror: '4' },
      { id: '1', label: 'Down-back', symbol: '↙', mirror: '3' },
      { id: '2', label: 'Down', symbol: '↓', mirror: '2' },
      { id: '3', label: 'Down-forward', symbol: '↘', mirror: '1' },
    ],
  },
}

function direction(id: string, marker?: MotionMarker): MotionToken {
  return { kind: 'direction', id, ...(marker === undefined ? {} : { marker }) }
}

function action(id: string, marker?: MotionMarker): MotionToken {
  return { kind: 'action', id, ...(marker === undefined ? {} : { marker }) }
}

function group(...tokens: MotionToken[]) {
  return { tokens }
}

function getGroups(source: string, mode: MotionGroupMode, macros: Record<string, string> = {}) {
  const parser = createSchemeEddieinputParser(SCHEME, macros)
  return getMotionGroups(parser.parse(source).steps, SCHEME, mode)
}

describe('compact motion markers', () => {
  it('marks a hold and release pair around other inputs', () => {
    expect(getGroups('[1] W20 LP W25 ]1[+6+HP', 'compact')).toEqual([
      group(direction('1', 'hold'), action('LP')),
      group(direction('1', 'release'), direction('6'), action('HP')),
    ])
  })

  it('collapses an immediately released hold into a compact hold', () => {
    expect(getGroups('[1] W45 ]1[ 6+HP', 'compact')).toEqual([
      group(direction('1', 'compact-hold'), direction('6'), action('HP')),
    ])
  })

  it('preserves button releases after compact holds', () => {
    expect(getGroups('[MP]+[MK] W20 ]MP[+]MK[', 'compact')).toEqual([
      group(action('MP', 'compact-hold'), action('MK', 'compact-hold')),
      group(action('MP', 'release'), action('MK', 'release')),
    ])
  })

  it('keeps a hold pair only for the input that has other presses between it and its release', () => {
    expect(getGroups('[4]+[LP] W45 ]4[ 6+HP W10 ]LP[', 'compact')).toEqual([
      group(direction('4', 'compact-hold'), action('LP', 'hold')),
      group(direction('6'), action('HP')),
      group(action('LP', 'release')),
    ])
  })

  it('marks two holds that never pair with a release', () => {
    expect(getGroups('[1] W30 [2] W10 ]2[ 9+LK', 'compact')).toEqual([
      group(direction('1', 'compact-hold'), direction('2', 'compact-hold'), direction('9'), action('LK')),
    ])
  })

  it('treats a typed neutral macro as an empty step', () => {
    expect(getGroups('[1] W45 5 6+HP', 'compact', { '5': ']1[' })).toEqual([
      group(direction('1', 'compact-hold'), direction('6'), action('HP')),
    ])
  })

  it('never treats repeated taps as a hold', () => {
    expect(getGroups('2 2 2 3 3 3 3 6+HK 6+HK 6+HK 6+HK 6+HK', 'compact')).toEqual([
      group(direction('2'), direction('3'), direction('6'), action('HK')),
    ])
  })

  it('keeps a slow motion in one group', () => {
    expect(getGroups('[7] W30 6', 'compact')).toEqual([
      group(direction('7', 'compact-hold'), direction('6')),
    ])
  })
})

describe('graph motion markers', () => {
  it('marks every explicit hold and release', () => {
    expect(getGroups('[4]+[LP] ]4[ 6+HP ]LP[', 'graph')).toEqual([
      group(direction('4', 'hold'), action('LP', 'hold')),
      group(direction('4', 'release'), direction('6'), action('HP')),
      group(action('LP', 'release')),
    ])
  })

  it('marks a same-step hold and release pair', () => {
    expect(getGroups('[MP]+[MK] ]MP[+]MK[', 'graph')).toEqual([
      group(action('MP', 'hold'), action('MK', 'hold')),
      group(action('MP', 'release'), action('MK', 'release')),
    ])
  })

  it('renders a typed neutral macro as a neutral token', () => {
    expect(getGroups('5 6+HP', 'graph', { '5': ']1[' })).toEqual([
      group(direction('5'), direction('6'), action('HP')),
    ])
  })

  it('renders a neutral written with a button as a neutral token', () => {
    expect(getGroups('[1] W45 ]1[+6+HP W10 5+MP W10 5+HK', 'graph', { '5': ']1[' })).toEqual([
      group(direction('1', 'hold'), direction('1', 'release'), direction('6'), action('HP')),
      group(direction('5'), action('MP')),
      group(direction('5'), action('HK')),
    ])
  })

  it('marks a hold with no release', () => {
    expect(getGroups('[7] 6', 'graph')).toEqual([
      group(direction('7', 'hold'), direction('6')),
    ])
  })
})

describe.each<MotionGroupMode>(['compact', 'graph'])('%s motion boundaries', (mode) => {
  it('ends a motion on a button release before the next direction', () => {
    expect(getGroups('2 3 6+]LP[ 4+HP', mode)).toEqual([
      group(direction('2'), direction('3'), direction('6'), action('LP', 'release')),
      group(direction('4'), action('HP')),
    ])
  })

  it('keeps simultaneous button releases together', () => {
    expect(getGroups('6+]LP[+]MP[ 5', mode)).toEqual([
      group(direction('6'), action('LP', 'release'), action('MP', 'release')),
      group(direction('5')),
    ])
  })

  it('keeps a direction release with the following button', () => {
    expect(getGroups('[4] ]4[ 6+HP', mode)).toEqual([
      group(direction('4', mode === 'graph' ? 'hold' : 'compact-hold'),
        ...(mode === 'graph' ? [direction('4', 'release')] : []), direction('6'), action('HP')),
    ])
  })

  it.each(['5', '[5]', ']5['])('treats %s as an unmarked direction within the motion', (neutral) => {
    expect(getGroups(`6 ${neutral} 4+HP`, mode)).toEqual([
      group(direction('6'), direction('5'), direction('4'), action('HP')),
    ])
  })

  it.each(['5', '[5]', ']5['])('normalizes %s through the neutral macro', (neutral) => {
    expect(getGroups(`6 ${neutral} 4+HP`, mode, { '5': ']1[' })).toEqual([
      group(direction('6'), ...(mode === 'graph' ? [direction('5')] : []), direction('4'), action('HP')),
    ])
  })
})
