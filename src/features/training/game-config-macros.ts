import { getHeldInput, getReleasedInput, SIMULTANEOUS_INPUT_SEPARATOR } from '../../lib/eddieinput'
import { getEddienputActionNotation } from '../../lib/eddieinput-config-generation.js'
import type { ConfigurableMacro, EddienputConfig, InputScheme } from './types'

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

export function getConfiguredMacroOption(macros: Record<string, string>, scheme: InputScheme, macro: ConfigurableMacro, selectedOptionId?: string) {
  const macroNotation = getEddienputActionNotation(scheme, macro.id)
  const configuredActions = macros[macroNotation]
  return macro.options.find((option) => option.id === selectedOptionId)
    ?? macro.options.find((option) => option.actions.map((action) => getEddienputActionNotation(scheme, action)).join(SIMULTANEOUS_INPUT_SEPARATOR) === configuredActions)
    ?? macro.options[0]
}

export function isPrimitiveActionOption(macro: ConfigurableMacro, actions: string[]) {
  return macro.kind === 'actionOverride' && actions.length === 1 && actions[0] === macro.id
}

export function getConfiguredGameConfig(config: EddienputConfig, scheme: InputScheme, macroSelections: Record<string, string>) {
  const macros = { ...getConfigMacros(config) }
  for (const macro of scheme.configurableMacros ?? []) {
    const selectedOption = getConfiguredMacroOption(macros, scheme, macro, macroSelections[macro.id])
    if (!selectedOption) continue
    const macroNotation = getEddienputActionNotation(scheme, macro.id)
    if (isPrimitiveActionOption(macro, selectedOption.actions)) {
      delete macros[macroNotation]
      delete macros[getHoldMacroKey(macroNotation)]
      delete macros[getReleaseMacroKey(macroNotation)]
      continue
    }
    const actionNotations = selectedOption.actions.map((action) => getEddienputActionNotation(scheme, action))
    macros[macroNotation] = actionNotations.join(SIMULTANEOUS_INPUT_SEPARATOR)
    macros[getHoldMacroKey(macroNotation)] = actionNotations.map((action) => getHoldMacroKey(action)).join(SIMULTANEOUS_INPUT_SEPARATOR)
    macros[getReleaseMacroKey(macroNotation)] = actionNotations.map((action) => getReleaseMacroKey(action)).join(SIMULTANEOUS_INPUT_SEPARATOR)
  }
  return { ...config, Macros: macros }
}
