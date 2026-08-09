import { getBindingActions, getDefaultBindings, getRemappedConfig } from './game-bindings'
import { getConfigMacros, getConfiguredGameConfig } from './game-config-macros'
import { DEFAULT_BINDING_LAYOUT, DEFAULT_CONTROLLER_NOTATION, GAME_DATA_KIND } from './constants'
import { getGameConfigPath, getSchemeSettingsKey } from './game-scheme'
import type { BindingAction, SchemeSettingsKey, BindingLayout, Character, ControllerNotation, EddienputConfig, Game, GameId, InputHistoryOrder, InputScheme, PlayerSide, SchemeId, SparseRecord } from './types'

export type TrainingConfigPreferences = {
  characters: SparseRecord<GameId, string>
  schemeIds: SparseRecord<GameId, SchemeId>
  defaultPressLengths: SparseRecord<SchemeSettingsKey, number>
  buttonBindings: SparseRecord<SchemeSettingsKey, Record<string, string>>
  bindingLayouts: SparseRecord<SchemeSettingsKey, BindingLayout>
  controllerNotations: SparseRecord<SchemeSettingsKey, ControllerNotation>
  macroSelections: SparseRecord<SchemeSettingsKey, Record<string, string>>
  keptMacros: SparseRecord<SchemeSettingsKey, Record<string, boolean>>
  side: PlayerSide
  inputHistoryOrder: InputHistoryOrder
}

export type MissingGameTrainingConfig = { missing: typeof GAME_DATA_KIND[keyof typeof GAME_DATA_KIND] }

export type ResolvedGameTrainingConfig = {
  gameCharacters: Character[]
  selectedCharacter: Character
  scheme: InputScheme
  side: PlayerSide
  inputHistoryOrder: InputHistoryOrder
  schemeSettingsKey: SchemeSettingsKey
  configPath: string
  defaultPressLength: number
  gameConfig: EddienputConfig | undefined
  remappedConfig: EddienputConfig | undefined
  macros: Record<string, string>
  bindingActions: BindingAction[]
  bindings: Record<string, string>
  bindingLayout: BindingLayout
  controllerNotation: ControllerNotation
  macroSelections: Record<string, string>
  keptMacros: Record<string, boolean>
}

export function deriveGameTrainingConfig(game: Game | undefined, gameCharacters: Character[], preferences: TrainingConfigPreferences): ResolvedGameTrainingConfig | MissingGameTrainingConfig | undefined {
  if (!game) return undefined

  const scheme = game.inputSchemes?.find((item) => item.id === preferences.schemeIds[game.id]) ?? game.inputSchemes?.[0]
  const selectedCharacter = gameCharacters.find((item) => item.id === preferences.characters[game.id]) ?? gameCharacters[0]
  if (!selectedCharacter) return { missing: GAME_DATA_KIND.character }
  if (!scheme) return { missing: GAME_DATA_KIND.scheme }

  const schemeSettingsKey = getSchemeSettingsKey(game.id, scheme.id)
  const gameConfig = game.configs?.[scheme.id]
  const configuredGameConfig = gameConfig ? getConfiguredGameConfig(gameConfig, scheme, preferences.macroSelections[schemeSettingsKey] ?? {}) : undefined
  const bindingActions = getBindingActions(scheme)
  const bindings = preferences.buttonBindings[schemeSettingsKey] ?? (configuredGameConfig ? getDefaultBindings(bindingActions, configuredGameConfig) : {})

  return {
    gameCharacters,
    selectedCharacter,
    scheme,
    side: preferences.side,
    inputHistoryOrder: preferences.inputHistoryOrder,
    schemeSettingsKey,
    configPath: getGameConfigPath(game.id, scheme.id),
    defaultPressLength: preferences.defaultPressLengths[schemeSettingsKey] ?? 1,
    gameConfig: configuredGameConfig,
    remappedConfig: configuredGameConfig ? getRemappedConfig(configuredGameConfig, scheme, bindingActions, bindings, preferences.keptMacros[schemeSettingsKey] ?? {}) : undefined,
    macros: getConfigMacros(configuredGameConfig),
    bindingActions,
    bindings,
    bindingLayout: preferences.bindingLayouts[schemeSettingsKey] ?? DEFAULT_BINDING_LAYOUT,
    controllerNotation: preferences.controllerNotations[schemeSettingsKey] ?? DEFAULT_CONTROLLER_NOTATION,
    macroSelections: preferences.macroSelections[schemeSettingsKey] ?? {},
    keptMacros: preferences.keptMacros[schemeSettingsKey] ?? {},
  }
}
