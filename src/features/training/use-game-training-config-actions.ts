import { useCallback, useMemo } from 'react'
import { useShallow } from 'zustand/shallow'
import { useGeneratorStore } from '@/store/generator-store'
import { selectGameTrainingConfigActions } from '@/store/generator-store-selectors'
import { MAX_PRESS_LENGTH_FRAMES, MIN_PRESS_LENGTH_FRAMES } from './constants'
import { getUpdatedBindings } from './game-bindings'
import { omitRecordKey, omitRecordKeysWithPrefix } from './record-utils'
import type { ResolvedGameTrainingConfig } from './game-training-config'
import { toSchemeId, type BindingLayout, type ControllerNotation, type Game, type PlayerSide, type ResetShortcutSelection } from './types'

export type GameTrainingConfigActions = {
  setCharacter: (character: string) => void
  setSide: (side: PlayerSide) => void
  setSchemeId: (schemeId: string) => void
  updateBinding: (buttonId: string, action: string) => void
  restoreSchemeSettings: () => void
  setDefaultPressLength: (value: number) => void
  setControllerNotation: (notation: ControllerNotation) => void
  setBindingLayout: (layout: BindingLayout) => void
  setMacroSelection: (macroId: string, optionId: string) => void
  setKeptMacro: (macroId: string, keep: boolean) => void
  setResetShortcut: (update: Partial<ResetShortcutSelection>) => void
}

export function useGameTrainingConfigActions(game: Game | undefined, config: ResolvedGameTrainingConfig | undefined): GameTrainingConfigActions {
  const gameId = game?.id
  const { setCharacter, setSchemeId, setDefaultPressLengths, setButtonBindings, setBindingLayouts, setControllerNotations, setMacroSelections, setKeptMacros, setResetShortcuts, setSide } = useGeneratorStore(useShallow(selectGameTrainingConfigActions))

  const setSelectedCharacter = useCallback((character: string) => {
    if (gameId) setCharacter(gameId, character)
  }, [gameId, setCharacter])

  const setSelectedScheme = useCallback((schemeId: string) => {
    if (gameId) setSchemeId(gameId, toSchemeId(schemeId))
  }, [gameId, setSchemeId])

  const updateBinding = useCallback((buttonId: string, action: string) => {
    if (!config) return
    const { bindingSettingsKey, bindingActions, bindings } = config
    setButtonBindings((current) => {
      const currentBindings = current[bindingSettingsKey] ?? bindings
      return { ...current, [bindingSettingsKey]: getUpdatedBindings(currentBindings, buttonId, action, bindingActions) }
    })
  }, [config, setButtonBindings])

  const restoreSchemeSettings = useCallback(() => {
    if (!config) return
    const { schemeSettingsKey } = config
    setDefaultPressLengths((current) => omitRecordKey(current, schemeSettingsKey))
    setButtonBindings((current) => omitRecordKeysWithPrefix(current, `${schemeSettingsKey}-`))
    setBindingLayouts((current) => omitRecordKey(current, schemeSettingsKey))
    setControllerNotations((current) => omitRecordKey(current, schemeSettingsKey))
    setMacroSelections((current) => omitRecordKey(current, schemeSettingsKey))
    setKeptMacros((current) => omitRecordKey(current, schemeSettingsKey))
    setResetShortcuts((current) => omitRecordKey(current, schemeSettingsKey))
  }, [config, setBindingLayouts, setButtonBindings, setControllerNotations, setDefaultPressLengths, setKeptMacros, setMacroSelections, setResetShortcuts])

  const setDefaultPressLength = useCallback((value: number) => {
    if (!config) return
    setDefaultPressLengths((current) => ({ ...current, [config.schemeSettingsKey]: Math.min(MAX_PRESS_LENGTH_FRAMES, Math.max(MIN_PRESS_LENGTH_FRAMES, value)) }))
  }, [config, setDefaultPressLengths])

  const setControllerNotation = useCallback((notation: ControllerNotation) => {
    if (!config) return
    setControllerNotations((current) => ({ ...current, [config.schemeSettingsKey]: notation }))
  }, [config, setControllerNotations])

  const setBindingLayout = useCallback((layout: BindingLayout) => {
    if (!config) return
    setBindingLayouts((current) => ({ ...current, [config.schemeSettingsKey]: layout }))
  }, [config, setBindingLayouts])

  const setMacroSelection = useCallback((macroId: string, optionId: string) => {
    if (!config) return
    setMacroSelections((current) => ({ ...current, [config.schemeSettingsKey]: { ...current[config.schemeSettingsKey], [macroId]: optionId } }))
  }, [config, setMacroSelections])

  const setKeptMacro = useCallback((macroId: string, keep: boolean) => {
    if (!config) return
    setKeptMacros((current) => ({ ...current, [config.schemeSettingsKey]: { ...current[config.schemeSettingsKey], [macroId]: keep } }))
  }, [config, setKeptMacros])

  const setResetShortcut = useCallback((update: Partial<ResetShortcutSelection>) => {
    if (!config) return
    setResetShortcuts((current) => ({
      ...current,
      [config.schemeSettingsKey]: { ...config.resetShortcut, ...update },
    }))
  }, [config, setResetShortcuts])

  return useMemo(() => ({
    setCharacter: setSelectedCharacter,
    setSide,
    setSchemeId: setSelectedScheme,
    updateBinding,
    restoreSchemeSettings,
    setDefaultPressLength,
    setControllerNotation,
    setBindingLayout,
    setMacroSelection,
    setKeptMacro,
    setResetShortcut,
  }), [restoreSchemeSettings, setBindingLayout, setControllerNotation, setDefaultPressLength, setKeptMacro, setMacroSelection, setResetShortcut, setSelectedCharacter, setSelectedScheme, setSide, updateBinding])
}
