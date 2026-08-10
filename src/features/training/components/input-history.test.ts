import { describe, expect, it } from 'vitest'
import { getInputHistoryEntries } from './input-history'
import { toSchemeId, type InputScheme } from '../types'

const SCHEME: InputScheme = {
  id: toSchemeId('test'),
  name: 'Test',
  actions: ['LP'],
  bindableActions: ['LP'],
  defaultBindings: { default: {} },
  specialActions: ['FN'],
  directionNotation: { neutral: '5', directions: [{ id: '5', label: 'Neutral', symbol: '○', mirror: '5' }] },
}

describe('input history', () => {
  it('does not render non-physical special actions', () => {
    expect(getInputHistoryEntries('START+BEEP+FN\nLP+START\nBEEP', undefined, SCHEME, {})).toEqual([
      { direction: '5', actions: [], frames: 1 },
      { direction: '5', actions: ['LP'], frames: 1 },
      { direction: '5', actions: [], frames: 1 },
    ])
  })
})
