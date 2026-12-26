import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { isIntegerAtLeast, isRecord } from '@/engine'
import { RESERVED_KEYS, type ControllerBindings } from '@/features/controller/bindings'
import { DIRECTION_DISPLAY_STYLE, type DirectionDisplayStyle } from '@/features/controller/direction-display-style'
import { parseDrillSearch, type DrillSettings } from '@/features/input-trainer/drill-options'
import { BINDING_LAYOUTS, CONTROLLER_NOTATIONS } from '@/features/training/constants'
import type { BindingLayout, ControllerNotation, GameId, SchemeSettingsKey, SparseRecord } from '@/features/training/types'
import { isNotationProfileId, type NotationProfileId } from '@/lib/notation-profiles'

const TRAINER_SETTINGS_STORAGE_KEY = 'dojo-input-trainer-settings'

export type TrainerSettings = DrillSettings & {
  notationProfile?: NotationProfileId
  directionStyle?: DirectionDisplayStyle
  controllerLayout?: BindingLayout
  controllerNotation?: ControllerNotation
  character?: string
}

type InputTrainerStore = {
  settings: SparseRecord<GameId, TrainerSettings>
  bindings: SparseRecord<SchemeSettingsKey, ControllerBindings>
  updateSettings: (gameId: GameId, settings: TrainerSettings) => void
  setBindings: (key: SchemeSettingsKey, bindings: ControllerBindings | undefined) => void
}

function readOption<T extends string>(value: unknown, options: readonly T[]): T | undefined {
  return options.find((option) => option === value)
}

function readSettings(value: unknown): TrainerSettings | undefined {
  if (!isRecord(value)) return undefined
  const { side, delay } = parseDrillSearch({ side: value.side, delay: value.inputDelayFrames })
  return {
    side,
    inputDelayFrames: delay,
    notationProfile: isNotationProfileId(value.notationProfile) ? value.notationProfile : undefined,
    directionStyle: readOption(value.directionStyle, Object.values(DIRECTION_DISPLAY_STYLE)),
    controllerLayout: readOption(value.controllerLayout, BINDING_LAYOUTS),
    controllerNotation: readOption(value.controllerNotation, CONTROLLER_NOTATIONS),
    character: typeof value.character === 'string' && value.character !== '' ? value.character : undefined,
  }
}

function readDeviceBindings<TValue>(saved: Record<string, unknown>, isUsable: (value: unknown) => value is TValue): Record<string, TValue> {
  const used = new Set<TValue>()
  return Object.fromEntries(Object.entries(saved).flatMap(([control, value]) => {
    if (!isUsable(value) || used.has(value)) return []
    used.add(value)
    return [[control, value] as const]
  }))
}

function readBindings(value: unknown): ControllerBindings | undefined {
  if (!isRecord(value) || !isRecord(value.keyboard) || !isRecord(value.gamepad)) return undefined
  const keyboard = readDeviceBindings(value.keyboard, (key): key is string => typeof key === 'string' && key.length > 0 && !RESERVED_KEYS.has(key))
  const gamepad = readDeviceBindings(value.gamepad, (button): button is number => isIntegerAtLeast(button, 0))
  // Rebinding never leaves the keyboard empty.
  return Object.keys(keyboard).length > 0 ? { keyboard, gamepad } : undefined
}

function readEntries<T>(value: unknown, parse: (entry: unknown) => T | undefined): Record<string, T | undefined> {
  return isRecord(value) ? Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, parse(entry)])) : {}
}

export const useInputTrainerStore = create<InputTrainerStore>()(persist((set) => ({
  settings: {},
  bindings: {},
  updateSettings: (gameId, settings) => set((state) => ({ settings: { ...state.settings, [gameId]: { ...state.settings[gameId], ...settings } } })),
  setBindings: (key, bindings) => set((state) => ({ bindings: { ...state.bindings, [key]: bindings } })),
}), {
  name: TRAINER_SETTINGS_STORAGE_KEY,
  merge: (saved, current) => isRecord(saved) ? {
    ...current,
    settings: readEntries(saved.settings, readSettings),
    bindings: readEntries(saved.bindings, readBindings),
  } : current,
}))
