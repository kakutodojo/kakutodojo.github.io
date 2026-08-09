import { getHeldInput, getReleasedInput, SIMULTANEOUS_INPUT_SEPARATOR } from '../../lib/eddieinput'
import type { EddienputConfig, InputScheme } from './types'

function getStringRecord(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
}

export function getHoldMacroKey(macroId: string) {
  return getHeldInput(macroId)
}

export function getReleaseMacroKey(macroId: string) {
  return getReleasedInput(macroId)
}

export function getConfigMacros(config: unknown) {
  const macros = config && typeof config === 'object' && !Array.isArray(config)
    ? (config as Record<string, unknown>).Macros
    : undefined
  return getStringRecord(macros)
}

export function getConfiguredGameConfig(config: EddienputConfig, scheme: InputScheme, macroSelections: Record<string, string>) {
  const macros = { ...getConfigMacros(config) }
  for (const macro of scheme.configurableMacros ?? []) {
    const selectedOption = macro.options.find((option) => option.id === macroSelections[macro.id])
      ?? macro.options.find((option) => option.actions.join(SIMULTANEOUS_INPUT_SEPARATOR) === macros[macro.id]) ?? macro.options[0]
    if (!selectedOption) continue
    macros[macro.id] = selectedOption.actions.join(SIMULTANEOUS_INPUT_SEPARATOR)
    macros[getHoldMacroKey(macro.id)] = selectedOption.actions.map((action) => getHoldMacroKey(action)).join(SIMULTANEOUS_INPUT_SEPARATOR)
    macros[getReleaseMacroKey(macro.id)] = selectedOption.actions.map((action) => getReleaseMacroKey(action)).join(SIMULTANEOUS_INPUT_SEPARATOR)
  }
  return { ...config, Macros: macros }
}
