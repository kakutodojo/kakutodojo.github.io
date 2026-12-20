import { describe, expect, it } from 'vitest'
import { BINDING_LAYOUT } from './constants'
import { getActionNotationLabels, getBindingActions, getDefaultBindings, getRemappedConfig, getUpdatedBindings } from './game-bindings'
import { toSchemeId, type BindingAction, type EddienputConfiguration, type InputScheme } from './types'

const SCHEME: InputScheme = {
  id: toSchemeId('classic'),
  name: 'Classic',
  actions: ['LP', 'LK'],
  directionNotation: { neutral: '5', directions: [{ id: '5', label: 'Neutral', symbol: '○', mirror: '5' }] },
  bindableActions: [
    'LP',
    { id: 'TH', label: 'Throw', fallbackMacros: ['TH'] },
  ],
  defaultBindings: { default: { BtnX: 'LP' } },
  configurableMacros: [{ id: 'PP', options: [{ id: 'LMP', actions: ['LP', 'MP'] }] }],
}

const CONFIG: EddienputConfiguration = {
  FPS: 60,
  Symbols: { Legacy: 'BtnBack' },
  Macros: {
    TH: 'LP+LK',
    '[TH]': '[LP]+[LK]',
    ']TH[': ']LP[+]LK[',
    PP: 'LP+MP',
    '[PP]': '[LP]+[MP]',
    ']PP[': ']LP[+]MP[',
    KEEP: 'HP',
  },
  P1_directions: {},
  P2_directions: {},
}

describe('game bindings', () => {
  it('uses scheme defaults instead of Eddienput symbols', () => {
    expect(getDefaultBindings(getBindingActions(SCHEME), SCHEME, BINDING_LAYOUT.leverless)).toEqual({ BtnX: 'LP' })
  })

  it('uses a compact binding label with a descriptive-label fallback', () => {
    const scheme = {
      ...SCHEME,
      bindableActions: [
        'LP',
        { id: 'TH', label: 'LP+LK (Throw)', bindingLabel: 'T', fallbackMacros: ['TH'] },
        { id: 'DI', label: 'HP+HK (Drive Impact)' },
      ],
    } satisfies InputScheme

    expect(getBindingActions(scheme)).toEqual([
      { key: 'LP', label: 'LP', selectionLabel: 'LP' },
      { key: 'TH', label: 'T', selectionLabel: 'LP+LK (Throw)', fallbackMacros: ['TH'] },
      { key: 'DI', label: 'HP+HK (Drive Impact)', selectionLabel: 'HP+HK (Drive Impact)' },
    ])
  })

  it('uses notation with an ID fallback independently of binding labels', () => {
    const scheme = {
      ...SCHEME,
      actions: ['l', 'A', 'TH'],
      bindableActions: [
        { id: 'l', label: 'Light attack', bindingLabel: 'Light', notation: 'L' },
        { id: 'A', label: 'Assist' },
        { id: 'TH', label: 'Throw' },
      ],
    } satisfies InputScheme

    expect(getActionNotationLabels(scheme)).toEqual({ l: 'L', A: 'A', TH: 'TH' })
    expect(getBindingActions(scheme)[0]).toEqual({ key: 'l', label: 'Light', selectionLabel: 'Light attack' })
  })

  it('replaces conflicting bindings by button, action, and label', () => {
    const actions: BindingAction[] = [
      { key: 'LP', label: 'LP', selectionLabel: 'LP' },
      { key: 'TH', label: 'Throw', selectionLabel: 'Throw' },
      { key: 'LPK', label: 'Throw', selectionLabel: 'LP+LK' },
    ]

    expect(getUpdatedBindings({ BtnA: 'TH', BtnB: 'LPK', BtnC: 'LP' }, 'BtnD', 'LPK', actions)).toEqual({ BtnC: 'LP', BtnD: 'LPK' })
    expect(getUpdatedBindings({ BtnA: 'TH', BtnB: 'LP' }, 'BtnA', '', actions)).toEqual({ BtnB: 'LP' })
  })

  it('assigns Tag and its descriptive chord independently when binding labels are unique', () => {
    const actions: BindingAction[] = [
      { key: 'T', label: 'T', selectionLabel: 'T (Tag)' },
      { key: 'M+H', label: 'M+H', selectionLabel: 'M+H (Throw)' },
    ]

    const tagged = getUpdatedBindings({}, 'BtnA', 'T', actions)
    const taggedAndThrown = getUpdatedBindings(tagged, 'BtnB', 'M+H', actions)

    expect(taggedAndThrown).toEqual({ BtnA: 'T', BtnB: 'M+H' })
    expect(getUpdatedBindings(taggedAndThrown, 'BtnA', 'T', actions)).toEqual({ BtnB: 'M+H', BtnA: 'T' })
  })

  it('maps bound actions to symbols and removes their fallback macros', () => {
    const config = getRemappedConfig(CONFIG, SCHEME, getBindingActions(SCHEME), { BtnA: 'TH', BtnB: 'LMP' }, {})

    expect(config.Symbols).toEqual({ Legacy: 'BtnBack', TH: 'BtnA', PP: 'BtnB' })
    expect(config.Macros).toEqual({ KEEP: 'HP' })
  })

  it('generates config symbols from notation rather than the compact binding label', () => {
    const scheme = {
      ...SCHEME,
      actions: ['light'],
      bindableActions: [{ id: 'light', label: 'Light attack', bindingLabel: 'Lt', notation: 'L' }],
      defaultBindings: { default: { BtnX: 'light' } },
    } satisfies InputScheme

    expect(getRemappedConfig(CONFIG, scheme, getBindingActions(scheme), { BtnA: 'light' }, {}).Symbols).toMatchObject({ L: 'BtnA' })
    expect(getRemappedConfig(CONFIG, scheme, getBindingActions(scheme), { BtnA: 'light' }, {}).Symbols).not.toHaveProperty('Lt')
  })

  it('keeps explicitly retained fallback macros', () => {
    const config = getRemappedConfig(CONFIG, SCHEME, getBindingActions(SCHEME), { BtnA: 'TH' }, { TH: true })

    expect(config.Symbols).toMatchObject({ TH: 'BtnA' })
    expect(config.Macros).toMatchObject({
      TH: 'LP+LK',
      '[TH]': '[LP]+[LK]',
      ']TH[': ']LP[+]LK[',
    })
  })

  it('hides RESET from the binding picker and maps it to the configured shortcut', () => {
    const scheme = {
      ...SCHEME,
      bindableActions: [...SCHEME.bindableActions, 'FN', { id: 'RESET', label: 'Reset position', bindingLabel: 'Reset' }],
      resetAction: 'RESET',
      resetShortcut: { functionModifier: 'FN' },
    } satisfies InputScheme
    const actions = getBindingActions(scheme)
    expect(actions.find((action) => action.key === 'RESET')).toBeUndefined()

    const withModifier = getRemappedConfig(CONFIG, scheme, actions, { BtnA: 'FN', BtnX: 'LP' }, {}, { buttonId: 'BtnShoulderL', useFunctionModifier: true })
    expect(withModifier.Macros).toMatchObject({ RESET: 'FN+RESET_BUTTON' })
    expect(withModifier.Symbols).toMatchObject({ FN: 'BtnA', LP: 'BtnX', RESET_BUTTON: 'BtnShoulderL' })
    expect(withModifier.Symbols).not.toHaveProperty('RESET')

    const withoutModifier = getRemappedConfig(CONFIG, scheme, actions, { BtnA: 'FN', BtnX: 'LP' }, {}, { buttonId: 'BtnShoulderL', useFunctionModifier: false })
    expect(withoutModifier.Macros).toMatchObject({ RESET: 'RESET_BUTTON' })

    const sameButton = getRemappedConfig(CONFIG, scheme, actions, { BtnA: 'FN' }, {}, { buttonId: 'BtnA', useFunctionModifier: true })
    expect(sameButton.Macros).not.toHaveProperty('RESET')
    expect(sameButton.Symbols).not.toHaveProperty('RESET_BUTTON')

    const unboundModifier = getRemappedConfig(CONFIG, scheme, actions, { BtnX: 'LP' }, {}, { buttonId: 'BtnShoulderR', useFunctionModifier: true })
    expect(unboundModifier.Macros).not.toHaveProperty('RESET')
    expect(unboundModifier.Symbols).not.toHaveProperty('RESET_BUTTON')
  })
})
