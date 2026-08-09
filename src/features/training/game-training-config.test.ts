import { describe, expect, it } from 'vitest'
import { INPUT_HISTORY_ORDER, PLAYER_SIDE } from './constants'
import { deriveGameTrainingConfig, type TrainingConfigPreferences } from './game-training-config'
import { toSchemeSettingsKey, toGameId, toSchemeId, type Game } from './types'

const GAME: Game = {
  id: toGameId('demo'),
  name: 'Demo Game',
  shortName: 'Demo',
  description: 'A test game.',
  characters: ['ryu', 'ken'],
  inputSchemes: [
    { id: toSchemeId('classic'), name: 'Classic', actions: ['LP'], bindableActions: ['LP'], directionNotation: { neutral: '5', directions: [{ id: '5', label: 'Neutral', symbol: '○', mirror: '5' }] } },
    { id: toSchemeId('modern'), name: 'Modern', actions: ['M'], bindableActions: ['M'], directionNotation: { neutral: '5', directions: [{ id: '5', label: 'Neutral', symbol: '○', mirror: '5' }] } },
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
      buttonBindings: { [toSchemeSettingsKey('demo-modern')]: { Btn3: 'M' } },
    })

    expect(state).toMatchObject({
      selectedCharacter: { id: 'ken' },
      scheme: { id: 'modern' },
      schemeSettingsKey: 'demo-modern',
      defaultPressLength: 3,
      bindings: { Btn3: 'M' },
    })
  })

  it('reports missing character or scheme data', () => {
    expect(deriveGameTrainingConfig(GAME, [], DEFAULT_PREFERENCES)).toEqual({ missing: 'character' })
    expect(deriveGameTrainingConfig({ ...GAME, inputSchemes: [] }, [{ id: 'ryu', name: 'Ryu' }], DEFAULT_PREFERENCES)).toEqual({ missing: 'scheme' })
  })
})
