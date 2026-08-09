import { describe, expect, it } from 'vitest'
import { getBindingActions, getRemappedConfig, getUpdatedBindings } from './game-bindings'
import { toSchemeId, type BindingAction, type EddienputConfig, type InputScheme } from './types'

const SCHEME: InputScheme = {
  id: toSchemeId('classic'),
  name: 'Classic',
  actions: ['LP', 'LK'],
  directionNotation: { neutral: '5', directions: [{ id: '5', label: 'Neutral', symbol: '○', mirror: '5' }] },
  bindableActions: [
    'LP',
    { id: 'TH', label: 'Throw', fallbackMacros: ['TH'] },
  ],
  configurableMacros: [{ id: 'PP', options: [{ id: 'LMP', actions: ['LP', 'MP'] }] }],
}

const CONFIG: EddienputConfig = {
  FPS: 60,
  Symbols: { LP: 'BtnX', Legacy: 'BtnBack' },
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
  it('replaces conflicting bindings by button, action, and label', () => {
    const actions: BindingAction[] = [
      { key: 'LP', label: 'LP', selectionLabel: 'LP' },
      { key: 'TH', label: 'Throw', selectionLabel: 'Throw' },
      { key: 'LPK', label: 'Throw', selectionLabel: 'LP+LK' },
    ]

    expect(getUpdatedBindings({ BtnA: 'TH', BtnB: 'LPK', BtnC: 'LP' }, 'BtnD', 'LPK', actions)).toEqual({ BtnC: 'LP', BtnD: 'LPK' })
    expect(getUpdatedBindings({ BtnA: 'TH', BtnB: 'LP' }, 'BtnA', '', actions)).toEqual({ BtnB: 'LP' })
  })

  it('maps bound actions to symbols and removes their fallback macros', () => {
    const config = getRemappedConfig(CONFIG, SCHEME, getBindingActions(SCHEME), { BtnA: 'TH', BtnB: 'LMP' }, {})

    expect(config.Symbols).toEqual({ Legacy: 'BtnBack', TH: 'BtnA', PP: 'BtnB' })
    expect(config.Macros).toEqual({ KEEP: 'HP' })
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
})
