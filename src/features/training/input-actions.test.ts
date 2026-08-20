import { describe, expect, it } from 'vitest'
import { getAvailableEddieinputActions, getAvailableInputActions } from './input-actions'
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

  it('exposes parser notation while preserving canonical action IDs', () => {
    const scheme: InputScheme = {
      ...SCHEME,
      actions: ['light', 'K'],
      bindableActions: [{ id: 'light', label: 'Light attack', bindingLabel: 'Lt', notation: 'L' }, 'K'],
    }

    expect(getAvailableInputActions(scheme)).toEqual(['light', 'K', 'START', 'BEEP', 'FN'])
    expect(getAvailableEddieinputActions(scheme)).toEqual([{ id: 'light', notation: 'L' }, 'K', 'START', 'BEEP', 'FN'])
  })
})
