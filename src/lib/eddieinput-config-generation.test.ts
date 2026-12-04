import { describe, expect, it } from 'vitest'
import { getDefaultEddienputConfig, getOrderedEddienputMacroEntries, stringifyEddienputConfig } from './eddieinput-config-generation.js'

describe('Eddienput config generation', () => {
  it('orders macros so names containing other macro names come first', () => {
    const macros = {
      KK: 'LK+MK',
      '[KKK]': '[LK]+[MK]+[HK]',
      ']KK[': ']LK[+]MK[',
      ']KKK[': ']LK[+]MK[+]HK[',
      KKK: 'LK+MK+HK',
    }

    expect(getOrderedEddienputMacroEntries(macros).map(([name]) => name)).toEqual([
      '[KKK]',
      ']KKK[',
      ']KK[',
      'KKK',
      'KK',
    ])
  })

  it('adds default symbols while preserving other config fields', () => {
    const config = {
      FPS: 60,
      Symbols: { LP: 'BtnX' },
      Macros: { KK: 'LK+MK', KKK: 'LK+MK+HK' },
      P1_directions: {},
      P2_directions: {},
    }

    const generated = getDefaultEddienputConfig(config, {
      bindableActions: ['LP', 'MP'],
      defaultBindings: { default: { BtnX: 'LP', BtnY: 'MP' } },
    })

    expect(generated).toEqual({ ...config, Symbols: { LP: 'BtnX', MP: 'BtnY' } })
  })

  it('writes macros longest first even when a name is integer-like', () => {
    const config = { FPS: 60, Macros: { 5: '1', '[5]': '[1]', ']5[': ']1[' }, P1_directions: {} }
    const json = stringifyEddienputConfig(config)

    expect(json.indexOf('"[5]"')).toBeLessThan(json.indexOf('"5"'))
    expect(json.indexOf('"]5["')).toBeLessThan(json.indexOf('"5"'))
    expect(JSON.parse(json)).toEqual(config)
    expect(json.endsWith('}\n')).toBe(true)
  })

  it('writes configs without macros as plain JSON', () => {
    expect(stringifyEddienputConfig({ FPS: 60, Symbols: {} })).toBe('{\n  "FPS": 60,\n  "Symbols": {}\n}\n')
    expect(JSON.parse(stringifyEddienputConfig({ FPS: 60, Macros: {} }))).toEqual({ FPS: 60, Macros: {} })
  })
})
