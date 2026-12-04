import type { GameId } from '../features/training/types'
import type { GeneratorStore } from './generator-store'

export function selectGameTrainingConfigPreferences(state: GeneratorStore) {
  return {
    characters: state.characters,
    schemeIds: state.schemeIds,
    defaultPressLengths: state.defaultPressLengths,
    buttonBindings: state.buttonBindings,
    bindingLayouts: state.bindingLayouts,
    controllerNotations: state.controllerNotations,
    macroSelections: state.macroSelections,
    keptMacros: state.keptMacros,
    resetShortcuts: state.resetShortcuts,
    side: state.side,
    inputHistoryOrder: state.inputHistoryOrder,
  }
}

export function selectGameTrainingConfigActions(state: GeneratorStore) {
  return {
    setCharacter: state.setCharacter,
    setSchemeId: state.setSchemeId,
    setDefaultPressLengths: state.setDefaultPressLengths,
    setButtonBindings: state.setButtonBindings,
    setBindingLayouts: state.setBindingLayouts,
    setControllerNotations: state.setControllerNotations,
    setMacroSelections: state.setMacroSelections,
    setKeptMacros: state.setKeptMacros,
    setResetShortcuts: state.setResetShortcuts,
    setSide: state.setSide,
  }
}

export function selectPlaybackSections(gameId: GameId | undefined) {
  return (state: GeneratorStore) => ({
    sections: gameId ? state.sections[gameId] : undefined,
    setSections: state.setSections,
  })
}
