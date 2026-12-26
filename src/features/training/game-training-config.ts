import { getBindingActions, getDefaultBindings, getRemappedConfig, isResetAvailable } from './game-bindings'
import { getConfigMacros, getConfiguredGameConfig } from './game-config-macros'
import { BINDING_LAYOUTS, DEFAULT_BINDING_LAYOUT, DEFAULT_CONTROLLER_NOTATION, GAME_DATA_KIND, MIN_PRESS_LENGTH_FRAMES } from './constants'
import { getBindingSettingsKey, getGameConfigPath, getSchemeSettingsKey } from './game-scheme'
import type { BindingAction, BindingSettingsKey, SchemeSettingsKey, BindingLayout, Character, ControllerNotation, EddienputConfiguration, Game, GameId, InputHistoryOrder, InputScheme, PlayerSide, ResetShortcutSelection, SchemeId, SparseRecord } from './types'

export type TrainingConfigPreferences = {
  characters: SparseRecord<GameId, string>
  schemeIds: SparseRecord<GameId, SchemeId>
  defaultPressLengths: SparseRecord<SchemeSettingsKey, number>
  buttonBindings: SparseRecord<BindingSettingsKey, Record<string, string>>
  bindingLayouts: SparseRecord<SchemeSettingsKey, BindingLayout>
  controllerNotations: SparseRecord<SchemeSettingsKey, ControllerNotation>
  macroSelections: SparseRecord<SchemeSettingsKey, Record<string, string>>
  keptMacros: SparseRecord<SchemeSettingsKey, Record<string, boolean>>
  resetShortcuts: SparseRecord<SchemeSettingsKey, ResetShortcutSelection>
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
  bindingSettingsKey: BindingSettingsKey
  configPath: string
  defaultPressLength: number
  gameConfig: EddienputConfiguration | undefined
  remappedConfig: EddienputConfiguration | undefined
  macros: Record<string, string>
  bindingActions: BindingAction[]
  bindings: Record<string, string>
  bindingLayout: BindingLayout
  controllerNotation: ControllerNotation
  macroSelections: Record<string, string>
  keptMacros: Record<string, boolean>
  resetShortcut: ResetShortcutSelection
  unavailableActions: string[]
}

function getBindingLayout(value: BindingLayout | undefined) {
  return value && BINDING_LAYOUTS.includes(value) ? value : DEFAULT_BINDING_LAYOUT
}

export function deriveGameTrainingConfig(game: Game | undefined, gameCharacters: Character[], preferences: TrainingConfigPreferences): ResolvedGameTrainingConfig | MissingGameTrainingConfig | undefined {
  if (!game) return undefined

  const scheme = game.inputSchemes?.find((item) => item.id === preferences.schemeIds[game.id]) ?? game.inputSchemes?.[0]
  const selectedCharacter = gameCharacters.find((item) => item.id === preferences.characters[game.id]) ?? gameCharacters[0]
  if (!selectedCharacter) return { missing: GAME_DATA_KIND.character }
  if (!scheme) return { missing: GAME_DATA_KIND.scheme }

  const schemeSettingsKey = getSchemeSettingsKey(game.id, scheme.id)
  const bindingLayout = getBindingLayout(preferences.bindingLayouts[schemeSettingsKey])
  const bindingSettingsKey = getBindingSettingsKey(schemeSettingsKey, bindingLayout)
  const gameConfig = game.configs?.[scheme.id]
  const configuredGameConfig = gameConfig ? getConfiguredGameConfig(gameConfig, scheme, preferences.macroSelections[schemeSettingsKey] ?? {}) : undefined
  const bindingActions = getBindingActions(scheme)
  const bindings = preferences.buttonBindings[bindingSettingsKey] ?? getDefaultBindings(bindingActions, scheme, bindingLayout)

  const resetShortcut = preferences.resetShortcuts[schemeSettingsKey] ?? getDefaultResetShortcut(scheme)
  const resetAvailable = isResetAvailable(scheme, bindings, resetShortcut)
  const keptMacros = preferences.keptMacros[schemeSettingsKey] ?? {}

  return {
    gameCharacters,
    selectedCharacter,
    scheme,
    side: preferences.side,
    inputHistoryOrder: preferences.inputHistoryOrder,
    schemeSettingsKey,
    bindingSettingsKey,
    configPath: getGameConfigPath(game.id, scheme.id),
    defaultPressLength: preferences.defaultPressLengths[schemeSettingsKey] ?? MIN_PRESS_LENGTH_FRAMES,
    gameConfig: configuredGameConfig,
    remappedConfig: configuredGameConfig ? getRemappedConfig(configuredGameConfig, scheme, bindingActions, bindings, keptMacros, resetShortcut) : undefined,
    macros: getConfigMacros(configuredGameConfig),
    bindingActions,
    bindings,
    bindingLayout,
    controllerNotation: preferences.controllerNotations[schemeSettingsKey] ?? DEFAULT_CONTROLLER_NOTATION,
    macroSelections: preferences.macroSelections[schemeSettingsKey] ?? {},
    keptMacros,
    resetShortcut,
    unavailableActions: resetAvailable || scheme.resetAction === undefined ? [] : [scheme.resetAction],
  }
}

export function getDefaultResetShortcut(scheme: InputScheme): ResetShortcutSelection {
  if (!scheme.resetShortcut) return { buttonId: '', useFunctionModifier: false }
  return { buttonId: scheme.resetShortcut.defaultButton ?? '', useFunctionModifier: true }
}
