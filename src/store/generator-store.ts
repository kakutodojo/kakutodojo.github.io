import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { INPUT_HISTORY_ORDER, PLAYER_SIDE } from '../features/training/constants'
import type { BindingSettingsKey, SchemeSettingsKey, BindingLayout, ControllerNotation, GameId, InputHistoryOrder, InputSection, PlayerSide, ResetShortcutSelection, SchemeId, SparseRecord } from '../features/training/types'

export type GeneratorStore = {
  characters: SparseRecord<GameId, string>
  schemeIds: SparseRecord<GameId, SchemeId>
  defaultPressLengths: SparseRecord<SchemeSettingsKey, number>
  buttonBindings: SparseRecord<BindingSettingsKey, Record<string, string>>
  bindingLayouts: SparseRecord<SchemeSettingsKey, BindingLayout>
  controllerNotations: SparseRecord<SchemeSettingsKey, ControllerNotation>
  macroSelections: SparseRecord<SchemeSettingsKey, Record<string, string>>
  keptMacros: SparseRecord<SchemeSettingsKey, Record<string, boolean>>
  resetShortcuts: SparseRecord<SchemeSettingsKey, ResetShortcutSelection>
  sections: SparseRecord<GameId, InputSection[]>
  side: PlayerSide
  highlightMixups: boolean
  inputHistoryOrder: InputHistoryOrder
  setCharacter: (gameId: GameId, character: string) => void
  setSchemeId: (gameId: GameId, schemeId: SchemeId) => void
  setDefaultPressLengths: (update: (current: SparseRecord<SchemeSettingsKey, number>) => SparseRecord<SchemeSettingsKey, number>) => void
  setButtonBindings: (update: (current: SparseRecord<BindingSettingsKey, Record<string, string>>) => SparseRecord<BindingSettingsKey, Record<string, string>>) => void
  setBindingLayouts: (update: (current: SparseRecord<SchemeSettingsKey, BindingLayout>) => SparseRecord<SchemeSettingsKey, BindingLayout>) => void
  setControllerNotations: (update: (current: SparseRecord<SchemeSettingsKey, ControllerNotation>) => SparseRecord<SchemeSettingsKey, ControllerNotation>) => void
  setMacroSelections: (update: (current: SparseRecord<SchemeSettingsKey, Record<string, string>>) => SparseRecord<SchemeSettingsKey, Record<string, string>>) => void
  setKeptMacros: (update: (current: SparseRecord<SchemeSettingsKey, Record<string, boolean>>) => SparseRecord<SchemeSettingsKey, Record<string, boolean>>) => void
  setResetShortcuts: (update: (current: SparseRecord<SchemeSettingsKey, ResetShortcutSelection>) => SparseRecord<SchemeSettingsKey, ResetShortcutSelection>) => void
  setSections: (update: (current: SparseRecord<GameId, InputSection[]>) => SparseRecord<GameId, InputSection[]>) => void
  setSide: (side: PlayerSide) => void
  setHighlightMixups: (enabled: boolean) => void
  setInputHistoryOrder: (inputHistoryOrder: InputHistoryOrder) => void
}

export const useGeneratorStore = create<GeneratorStore>()(persist((set) => ({
  characters: {},
  schemeIds: {},
  defaultPressLengths: {},
  buttonBindings: {},
  bindingLayouts: {},
  controllerNotations: {},
  macroSelections: {},
  keptMacros: {},
  resetShortcuts: {},
  sections: {},
  side: PLAYER_SIDE.playerOne,
  highlightMixups: true,
  inputHistoryOrder: INPUT_HISTORY_ORDER.topToBottom,
  setCharacter: (gameId, character) => set((state) => ({ characters: { ...state.characters, [gameId]: character } })),
  setSchemeId: (gameId, schemeId) => set((state) => ({ schemeIds: { ...state.schemeIds, [gameId]: schemeId } })),
  setDefaultPressLengths: (update) => set((state) => ({ defaultPressLengths: update(state.defaultPressLengths) })),
  setButtonBindings: (update) => set((state) => ({ buttonBindings: update(state.buttonBindings) })),
  setBindingLayouts: (update) => set((state) => ({ bindingLayouts: update(state.bindingLayouts) })),
  setControllerNotations: (update) => set((state) => ({ controllerNotations: update(state.controllerNotations) })),
  setMacroSelections: (update) => set((state) => ({ macroSelections: update(state.macroSelections) })),
  setKeptMacros: (update) => set((state) => ({ keptMacros: update(state.keptMacros) })),
  setResetShortcuts: (update) => set((state) => ({ resetShortcuts: update(state.resetShortcuts) })),
  setSections: (update) => set((state) => ({ sections: update(state.sections) })),
  setSide: (side) => set({ side }),
  setHighlightMixups: (highlightMixups) => set({ highlightMixups }),
  setInputHistoryOrder: (inputHistoryOrder) => set({ inputHistoryOrder }),
}), {
  name: 'dojo-generator-settings',
}))
