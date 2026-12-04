import { describe, expect, it } from 'vitest'
import { BINDING_LAYOUT, INPUT_HISTORY_ORDER, PLAYER_SIDE } from './constants'
import { isResetAvailable } from './game-bindings'
import { deriveGameTrainingConfig, getDefaultResetShortcut, type TrainingConfigPreferences } from './game-training-config'
import { toBindingSettingsKey, toSchemeSettingsKey, toGameId, toSchemeId, type Game } from './types'

const GAME: Game = {
  id: toGameId('demo'),
  name: 'Demo Game',
  shortName: 'Demo',
  description: 'A test game.',
  characters: ['ryu', 'ken'],
  inputSchemes: [
    { id: toSchemeId('classic'), name: 'Classic', actions: ['LP'], bindableActions: ['LP'], defaultBindings: { default: { BtnX: 'LP' } }, directionNotation: { neutral: '5', directions: [{ id: '5', label: 'Neutral', symbol: '○', mirror: '5' }] } },
    { id: toSchemeId('modern'), name: 'Modern', actions: ['M'], bindableActions: ['M'], defaultBindings: { default: { BtnY: 'M' } }, directionNotation: { neutral: '5', directions: [{ id: '5', label: 'Neutral', symbol: '○', mirror: '5' }] } },
  ],
  configs: {
    [toSchemeId('classic')]: { FPS: 60, Symbols: { LP: 'BtnX' }, Macros: { TH: 'LP+LK' }, P1_directions: {}, P2_directions: {} },
    [toSchemeId('modern')]: { FPS: 60, Symbols: { M: 'BtnY' }, Macros: {}, P1_directions: {}, P2_directions: {} },
  },
}

const DEFAULT_PREFERENCES: TrainingConfigPreferences = {
  characters: {},
  schemeIds: {},
  defaultPressLengths: {},
  buttonBindings: {},
  bindingLayouts: {},
  controllerNotations: {},
  macroSelections: {},
  keptMacros: {},
  resetShortcuts: {},
  side: PLAYER_SIDE.playerOne,
  inputHistoryOrder: INPUT_HISTORY_ORDER.topToBottom,
}

describe('deriveGameTrainingConfig', () => {
  it('uses the first character and scheme with default settings', () => {
    const state = deriveGameTrainingConfig(GAME, [{ id: 'ryu', name: 'Ryu' }, { id: 'ken', name: 'Ken' }], DEFAULT_PREFERENCES)

    expect(state).toMatchObject({
      selectedCharacter: { id: 'ryu' },
      scheme: { id: 'classic' },
      schemeSettingsKey: 'demo-classic',
      configPath: 'configs\\dojo-demo-classic.json',
      defaultPressLength: 1,
      bindings: { BtnX: 'LP' },
      macros: { TH: 'LP+LK' },
    })
  })

  it('uses persisted character, scheme, and scheme settings', () => {
    const state = deriveGameTrainingConfig(GAME, [{ id: 'ryu', name: 'Ryu' }, { id: 'ken', name: 'Ken' }], {
      ...DEFAULT_PREFERENCES,
      characters: { [toGameId('demo')]: 'ken' },
      schemeIds: { [toGameId('demo')]: toSchemeId('modern') },
      defaultPressLengths: { [toSchemeSettingsKey('demo-modern')]: 3 },
      buttonBindings: { [toBindingSettingsKey('demo-modern-leverless')]: { Btn3: 'M' } },
    })

    expect(state).toMatchObject({
      selectedCharacter: { id: 'ken' },
      scheme: { id: 'modern' },
      schemeSettingsKey: 'demo-modern',
      defaultPressLength: 3,
      bindings: { Btn3: 'M' },
    })
  })

  it('uses bindings for the active layout', () => {
    const game: Game = {
      ...GAME,
      inputSchemes: [{
        ...GAME.inputSchemes![0]!,
        defaultBindings: {
          default: { BtnX: 'LP' },
          [BINDING_LAYOUT.gamepad]: { BtnB: 'LP' },
        },
      }],
    }
    const gamepadSchemeKey = toSchemeSettingsKey('demo-classic')
    const defaultState = deriveGameTrainingConfig(game, [{ id: 'ryu', name: 'Ryu' }], {
      ...DEFAULT_PREFERENCES,
      bindingLayouts: { [gamepadSchemeKey]: BINDING_LAYOUT.gamepad },
    })
    const preferences: TrainingConfigPreferences = {
      ...DEFAULT_PREFERENCES,
      bindingLayouts: { [gamepadSchemeKey]: BINDING_LAYOUT.gamepad },
      buttonBindings: { [toBindingSettingsKey('demo-classic-gamepad')]: { BtnY: 'LP' } },
    }

    const state = deriveGameTrainingConfig(game, [{ id: 'ryu', name: 'Ryu' }], preferences)

    if (!defaultState || 'missing' in defaultState) throw new Error('Expected resolved game training config')
    expect(defaultState).toMatchObject({ bindingLayout: BINDING_LAYOUT.gamepad })
    expect(defaultState.bindings).toEqual({ BtnB: 'LP' })
    expect(state).toMatchObject({
      bindingLayout: BINDING_LAYOUT.gamepad,
      bindingSettingsKey: 'demo-classic-gamepad',
      bindings: { BtnY: 'LP' },
    })
  })

  it('reports missing character or scheme data', () => {
    expect(deriveGameTrainingConfig(GAME, [], DEFAULT_PREFERENCES)).toEqual({ missing: 'character' })
    expect(deriveGameTrainingConfig({ ...GAME, inputSchemes: [] }, [{ id: 'ryu', name: 'Ryu' }], DEFAULT_PREFERENCES)).toEqual({ missing: 'scheme' })
  })
})

describe('reset shortcut availability', () => {
  const scheme = {
    ...GAME.inputSchemes![0]!,
    bindableActions: ['LP', 'FN', { id: 'RESET', label: 'Reset position' }],
    resetAction: 'RESET',
    resetShortcut: { functionModifier: 'FN', defaultButton: 'BtnShoulderR' },
  }

  it('provides the default shortcut and requires FN when it is enabled', () => {
    expect(getDefaultResetShortcut(scheme)).toEqual({ buttonId: 'BtnShoulderR', useFunctionModifier: true })
    expect(isResetAvailable(scheme, { BtnX: 'LP' }, { buttonId: 'BtnShoulderR', useFunctionModifier: true })).toBe(false)
    expect(isResetAvailable(scheme, { BtnA: 'FN' }, { buttonId: 'BtnShoulderR', useFunctionModifier: true })).toBe(true)
    expect(isResetAvailable(scheme, { BtnA: 'FN' }, { buttonId: 'BtnA', useFunctionModifier: true })).toBe(false)
    expect(isResetAvailable(scheme, { BtnA: 'FN' }, { buttonId: 'BtnShoulderR', useFunctionModifier: false })).toBe(true)
    expect(isResetAvailable(scheme, { BtnShoulderR: 'LP' }, { buttonId: 'BtnShoulderR', useFunctionModifier: false })).toBe(false)
    expect(isResetAvailable(scheme, {}, { buttonId: '', useFunctionModifier: true })).toBe(false)
  })

  it('keeps direct reset binding for schemes without a shortcut', () => {
    const direct = { ...scheme, resetShortcut: undefined }
    expect(getDefaultResetShortcut(direct)).toEqual({ buttonId: '', useFunctionModifier: false })
    expect(isResetAvailable(direct, { BtnBack: 'RESET' }, { buttonId: '', useFunctionModifier: false })).toBe(true)
    expect(isResetAvailable(direct, { BtnX: 'LP' }, { buttonId: '', useFunctionModifier: false })).toBe(false)
  })
})
