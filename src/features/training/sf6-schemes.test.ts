import { parse } from 'yaml'
import { describe, expect, it } from 'vitest'
import { parseEddieinput } from '../../lib/eddieinput'
import { getDefaultEddienputConfig } from '../../lib/eddieinput-config-generation.js'
import { BINDING_LAYOUTS } from './constants'
import { getBindingActions, getDefaultBindings } from './game-bindings'
import { getConfigMacros } from './game-config-macros'
import { getAvailableInputActions } from './input-actions'
import { generatePlayback } from './playback-generation'
import type { EddienputConfiguration, Game, InputScheme } from './types'

const SF6_GAME_PATH = '../../../data/games/sf6/game.yaml'
const SF6_GAME = parse(getRawFile(import.meta.glob('../../../data/games/sf6/game.yaml', { eager: true, import: 'default', query: '?raw' }) as Record<string, string>, SF6_GAME_PATH)) as Game
const GENERATED_MODERN_CONFIG = JSON.parse(getRawFile(import.meta.glob('../../../public/configs/dojo-sf6-modern.json', { eager: true, import: 'default', query: '?raw' }) as Record<string, string>, '../../../public/configs/dojo-sf6-modern.json')) as EddienputConfiguration
const MODERN_SCHEME = getScheme(SF6_GAME, 'modern')
const MODERN_CONFIG_SOURCE = SF6_GAME.configs?.[MODERN_SCHEME.id]
if (!MODERN_CONFIG_SOURCE) throw new Error('SF6 Modern config source is missing.')
const MODERN_CONFIG = getDefaultEddienputConfig(MODERN_CONFIG_SOURCE, MODERN_SCHEME)

const MODERN_ACTIONS = ['DI', 'DP', 'SP', 'A', 'L', 'M', 'H', 'TH'] as const
const CLASSIC_ONLY_ACTIONS = ['LP', 'MP', 'HP', 'LK', 'MK', 'HK'] as const
const MODERN_DEFAULT_BINDINGS = {
  BtnShoulderL: 'DI', BtnShoulderR: 'DP', BtnY: 'SP', TriggerR: 'A',
  BtnX: 'L', BtnA: 'M', BtnB: 'H', TriggerL: 'TH',
}

function getRawFile(files: Record<string, string>, path: string) {
  const source = files[path]
  if (!source) throw new Error(`Missing fixture: ${path}`)
  return source
}

function getScheme(game: Game, id: string): InputScheme {
  const scheme = game.inputSchemes?.find((item) => item.id === id)
  if (!scheme) throw new Error(`SF6 ${id} input scheme is missing.`)
  return scheme
}

describe('SF6 scheme data contracts', () => {
  it('defines the Modern-specific roster, labels, and unavailable Classic actions', () => {
    expect(MODERN_SCHEME.actions).toEqual(MODERN_ACTIONS)
    expect(getBindingActions(MODERN_SCHEME).map(({ key, label, selectionLabel }) => ({ key, label, selectionLabel }))).toEqual([
      { key: 'L', label: 'L', selectionLabel: 'L' },
      { key: 'M', label: 'M', selectionLabel: 'M' },
      { key: 'H', label: 'H', selectionLabel: 'H' },
      { key: 'SP', label: 'SP', selectionLabel: 'SP' },
      { key: 'DP', label: 'DP', selectionLabel: 'DP' },
      { key: 'DI', label: 'DI', selectionLabel: 'DI' },
      { key: 'A', label: 'Assist', selectionLabel: 'Assist' },
      { key: 'TH', label: 'Throw', selectionLabel: 'Throw' },
      { key: 'LM', label: 'L+M', selectionLabel: 'L+M' },
      { key: 'LH', label: 'L+H', selectionLabel: 'L+H' },
      { key: 'MH', label: 'M+H', selectionLabel: 'M+H' },
      { key: 'LMH', label: 'L+M+H', selectionLabel: 'L+M+H' },
      { key: 'HSP', label: 'H+SP', selectionLabel: 'H+SP' },
      { key: 'FN', label: 'FN', selectionLabel: 'FN' },
    ])
    const availableActions = getAvailableInputActions(MODERN_SCHEME)
    expect(availableActions).toEqual([...MODERN_ACTIONS, 'START', 'BEEP', 'FN', 'RESET'])
    for (const action of CLASSIC_ONLY_ACTIONS) expect(availableActions).not.toContain(action)
  })

  it('uses Modern defaults and style/config identities across every controller layout', () => {
    const bindingActions = getBindingActions(MODERN_SCHEME)
    for (const layout of BINDING_LAYOUTS) {
      expect(getDefaultBindings(bindingActions, MODERN_SCHEME, layout), `${layout} defaults`).toEqual(MODERN_DEFAULT_BINDINGS)
    }
    expect(MODERN_SCHEME.styleId).toBe('m')
    expect(MODERN_CONFIG?.Macros?.CLEAR).toBe('5+]DI[+]DP[+]SP[+]A[+]L[+]M[+]H[+]TH[')
  })

  it('generates Modern action symbols and player-relative direction mappings', () => {
    expect(MODERN_CONFIG.Symbols).toMatchObject({
      DI: 'BtnShoulderL',
      DP: 'BtnShoulderR',
      SP: 'BtnY',
      A: 'TriggerR',
      L: 'BtnX',
      M: 'BtnA',
      H: 'BtnB',
      TH: 'TriggerL',
      START: 'BtnStart',
    })
    expect(MODERN_CONFIG.P1_directions).toMatchObject({
      '2': { Dpad: 'down' },
      '3': { Dpad: 'down_right' },
      '4': { Dpad: 'left' },
      '6': { Dpad: 'right' },
    })
    expect(MODERN_CONFIG.P2_directions).toMatchObject({
      '2': { Dpad: 'down' },
      '3': { Dpad: 'down_left' },
      '4': { Dpad: 'right' },
      '6': { Dpad: 'left' },
    })
  })

  it('keeps Modern macros focused on neutral and clearing every Modern action', () => {
    const macros = getConfigMacros(MODERN_CONFIG)
    expect(macros).toEqual({
      '5': ']1[',
      '[5]': ']1[',
      ']5[': ']1[',
      CLEAR: '5+]DI[+]DP[+]SP[+]A[+]L[+]M[+]H[+]TH[',
    })
    expect(MODERN_SCHEME.configurableMacros).toBeUndefined()

    expect(parseEddieinput('[DI]+[A] W1 CLEAR', getAvailableInputActions(MODERN_SCHEME), macros, MODERN_SCHEME.directionNotation)).toEqual([
      { direction: '5', actions: ['DI', 'A'] },
      { direction: '5', actions: ['DI', 'A'] },
      { direction: '5', actions: [] },
    ])
  })

  it('keeps the generated Modern config in parity with its YAML source', () => {
    expect(GENERATED_MODERN_CONFIG).toEqual(MODERN_CONFIG)
  })

  it('accepts Modern notation/actions and generates the Modern playback config path', () => {
    const actions = getAvailableInputActions(MODERN_SCHEME)
    const macros = getConfigMacros(MODERN_CONFIG)
    expect(parseEddieinput('6+SP A TH [L] W1 ]L[', actions, macros, MODERN_SCHEME.directionNotation)).toEqual([
      { direction: '6', actions: ['SP'] },
      { direction: '5', actions: ['A'] },
      { direction: '5', actions: ['TH'] },
      { direction: '5', actions: ['L'] },
      { direction: '5', actions: ['L'] },
      { direction: '5', actions: [] },
    ])
    expect(() => parseEddieinput('LP', actions, macros, MODERN_SCHEME.directionNotation)).toThrow('Unknown input “LP”.')
    for (const input of ['sp', 'a', 'th', 'clear']) {
      expect(() => parseEddieinput(input, actions, macros, MODERN_SCHEME.directionNotation)).toThrow(`Unknown input “${input}”.`)
    }

    const playback = generatePlayback(SF6_GAME, MODERN_SCHEME, macros, [{
      id: 1,
      description: '',
      loopCount: 1,
      blocks: [{ kind: 'sequence', sequence: { id: 1, description: '', source: '6+SP A TH', loops: 1 } }],
    }])
    expect(playback.generatedPlayback).toBe('configs\\dojo-sf6-modern.json\n\n6+SP A TH')
    expect(playback.playbackError).toBeUndefined()
  })
})
