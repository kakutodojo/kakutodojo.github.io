import { describe, expect, it } from 'vitest'
import { getConfigMacros, getConfiguredGameConfig, getHoldMacroKey, getReleaseMacroKey } from './game-config-macros'
import { toSchemeId, type EddienputConfig, type InputScheme } from './types'

const SCHEME: InputScheme = {
  id: toSchemeId('default'),
  name: 'Default',
  actions: ['LP', 'MP', 'HP'],
  bindableActions: ['LP'],
  defaultBindings: { default: {} },
  directionNotation: { neutral: 'n', directions: [{ id: 'n', label: 'Neutral', symbol: '○', mirror: 'n' }] },
  configurableMacros: [{
    id: 'PP',
    options: [
      { id: 'LMP', actions: ['LP', 'MP'] },
      { id: 'LHP', actions: ['LP', 'HP'] },
    ],
  }],
}

describe('game config macros', () => {
  it('keeps only string config macros', () => {
    const config = { Macros: { PP: 'LP+MP', Invalid: 1, Nested: { value: 'LP' } } }

    expect(getConfigMacros(config)).toEqual({ PP: 'LP+MP' })
    expect(getConfigMacros(undefined)).toEqual({})
  })

  it('uses selected configurable macro options and adds hold/release variants', () => {
    const config: EddienputConfig = { FPS: 60, Symbols: {}, Macros: { PP: 'LP+MP', KEEP: 'HK' }, P1_directions: {}, P2_directions: {} }
    const configured = getConfiguredGameConfig(config, SCHEME, { PP: 'LHP' })

    expect(config).toEqual({ FPS: 60, Symbols: {}, Macros: { PP: 'LP+MP', KEEP: 'HK' }, P1_directions: {}, P2_directions: {} })
    expect(configured.Macros).toEqual({
      PP: 'LP+HP',
      KEEP: 'HK',
      '[PP]': '[LP]+[HP]',
      ']PP[': ']LP[+]HP[',
    })
  })

  it('uses the existing macro value when no explicit selection is persisted', () => {
    const configured = getConfiguredGameConfig({ FPS: 60, Symbols: {}, Macros: { PP: 'LP+HP' }, P1_directions: {}, P2_directions: {} }, SCHEME, {})

    expect(configured.Macros).toMatchObject({ PP: 'LP+HP' })
    expect(getHoldMacroKey('PP')).toBe('[PP]')
    expect(getReleaseMacroKey('PP')).toBe(']PP[')
  })
})
