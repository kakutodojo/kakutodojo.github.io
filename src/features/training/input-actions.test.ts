import { describe, expect, it } from 'vitest'
import { getAvailableInputActions, getControllerActionRows } from './input-actions'
import { toSchemeId, type InputScheme } from './types'

const SCHEME: InputScheme = {
  id: toSchemeId('default'),
  name: 'Default',
  actions: ['P', 'K'],
  bindableActions: ['P'],
  defaultBindings: { default: {} },
  specialActions: ['FN'],
  directionNotation: { neutral: 'n', directions: [{ id: 'n', label: 'Neutral', symbol: '○', mirror: 'n' }] },
}

describe('input actions', () => {
  it('combines scheme and global special actions without duplicates', () => {
    expect(getAvailableInputActions(SCHEME)).toEqual(['P', 'K', 'START', 'BEEP', 'FN'])
  })

  it('uses supplied rows or groups actions into controller rows', () => {
    expect(getControllerActionRows(['A', 'B', 'C', 'D', 'E'])).toEqual([['A', 'B', 'C', 'D'], ['E']])
    expect(getControllerActionRows(['A'], [['A']])).toEqual([['A']])
  })
})
