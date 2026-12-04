import { describe, expect, it } from 'vitest'
import { ACTION_STYLE_SURFACE, getActionStyleClass } from '../../../lib/action-style-class'
import { getBindingButtonPresentation } from './binding-button'

const BUTTON = {
  id: 'BtnX',
  xboxLabel: 'X',
  playstationLabel: 'Square',
  pcLabel: 'X',
  switchLabel: 'Y',
}

describe('binding button presentation', () => {
  it('keeps a colored compact label separate from the full picker label', () => {
    const presentation = getBindingButtonPresentation({
      button: BUTTON,
      actions: [{ key: 'PPP', label: 'LP+MP+HP', selectionLabel: 'LP+MP+HP', compactLabel: 'PPP', labelActions: ['LP', 'MP', 'HP'] }],
      bindings: { BtnX: 'PPP' },
      notation: 'xbox',
      gameId: 'sf6',
      styleId: 'c',
    })

    expect(presentation.selectedLabel).toBe('PPP')
    expect(presentation.description).toBe('LP+MP+HP')
    expect(presentation.options[0]?.label).toBe('LP+MP+HP')
    expect(presentation.options[0]?.labelParts).toEqual([
      { label: 'LP', className: 'binding-action-sf6-c-lp' },
      { label: 'MP', className: 'binding-action-sf6-c-mp' },
      { label: 'HP', className: 'binding-action-sf6-c-hp' },
    ])
    expect(presentation.labelParts).toEqual([
      { label: 'P', className: 'binding-action-sf6-c-lp' },
      { label: 'P', className: 'binding-action-sf6-c-mp' },
      { label: 'P', className: 'binding-action-sf6-c-hp' },
    ])
  })

  it('keeps compact labels and exposes descriptive accessible context', () => {
    const actions = [
      { key: 'qs', label: 'QS', selectionLabel: 'QS (Quick Skill)' },
      { key: 'lm', label: 'L+M', selectionLabel: 'L+M (Dash)' },
      { key: 'la', label: 'L+A', selectionLabel: 'L+A' },
    ]

    expect(getBindingButtonPresentation({
      button: BUTTON,
      actions,
      bindings: { BtnX: 'qs' },
      notation: 'xbox',
      gameId: 'test',
      styleId: 'standard',
    })).toEqual({
      bindingClass: getActionStyleClass(ACTION_STYLE_SURFACE.bindingAction, 'test', 'standard', 'qs'),
      colorClass: 'controller-notation-label',
      description: 'QS (Quick Skill)',
      label: 'X',
      pickerLabel: 'Bind X',
      remappable: true,
      selectedLabel: 'QS',
      options: [
        { className: 'binding-action-test-standard-qs', description: 'QS (Quick Skill)', key: 'qs', label: 'QS' },
        { className: 'binding-action-test-standard-lm', description: 'L+M (Dash)', key: 'lm', label: 'L+M' },
        { className: 'binding-action-test-standard-la', description: undefined, key: 'la', label: 'L+A' },
      ],
    })
  })

  it('does not duplicate a compact label as its description', () => {
    const presentation = getBindingButtonPresentation({
      button: BUTTON,
      actions: [{ key: 'L', label: 'L', selectionLabel: 'L' }],
      bindings: { BtnX: 'L' },
      notation: 'xbox',
      gameId: 'test',
      styleId: 'standard',
    })

    expect(presentation.description).toBeUndefined()
    expect(presentation.options[0]?.description).toBeUndefined()
  })
})
