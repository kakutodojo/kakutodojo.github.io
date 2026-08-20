import { CONTROLLER_BUTTONS, DEFAULT_BINDING_PROFILE } from './constants'
import { getConfiguredMacroOption, getConfigMacros, getHoldMacroKey, getReleaseMacroKey, isPrimitiveActionOption } from './game-config-macros'
import { SIMULTANEOUS_INPUT_SEPARATOR } from '../../lib/eddieinput'
import { getEddienputActionNotation } from '../../lib/eddieinput-config-generation.js'
import type { BindingAction, BindingLayout, EddienputConfig, InputScheme } from './types'

export function getBindingActions(scheme: InputScheme) {
  return scheme.bindableActions.map((action): BindingAction => {
    if (typeof action === 'string') return { key: action, label: action, selectionLabel: action }
    return {
      key: action.id,
      label: action.bindingLabel ?? action.label,
      selectionLabel: action.label,
      ...(action.fallbackMacros === undefined ? {} : { fallbackMacros: action.fallbackMacros }),
    }
  })
}

export function getActionNotationLabels(scheme: InputScheme) {
  return Object.fromEntries(scheme.bindableActions.map((action) => {
    const actionId = typeof action === 'string' ? action : action.id
    return [actionId, getEddienputActionNotation(scheme, actionId)]
  }))
}

export function getDefaultBindings(actions: BindingAction[], scheme: InputScheme, layout: BindingLayout) {
  const layoutDefaults = scheme.defaultBindings[layout] ?? scheme.defaultBindings[DEFAULT_BINDING_PROFILE]
  return Object.fromEntries(Object.entries(layoutDefaults).filter(([, action]) => actions.some((item) => item.key === action)))
}

export function getUpdatedBindings(bindings: Record<string, string>, buttonId: string, action: string, actions: BindingAction[]) {
  const selectedAction = actions.find((item) => item.key === action)
  const nextBindings = Object.fromEntries(Object.entries(bindings).filter(([currentButtonId, currentAction]) => {
    const currentBinding = actions.find((item) => item.key === currentAction)
    return currentButtonId !== buttonId && currentAction !== action && currentBinding?.label !== selectedAction?.label
  }))
  if (action) nextBindings[buttonId] = action
  return nextBindings
}

export function getRemappedConfig(config: EddienputConfig, scheme: InputScheme, actions: BindingAction[], bindings: Record<string, string>, keptMacros: Record<string, boolean>) {
  const actionKeys = new Set(actions.map((action) => action.key))
  const actionNotations = new Set(actions.map((action) => getEddienputActionNotation(scheme, action.key)))
  const boundMacros = new Set<string>(Object.values(bindings).flatMap((action) => (
    actions.find((binding) => binding.key === action)?.fallbackMacros ?? []
  )))
  const directConfigurableMacros = new Map<string, string>()
  const actionOverrideSymbols = new Map<string, string>()
  const overriddenActionIds = new Set<string>()
  for (const macro of scheme.configurableMacros ?? []) {
    const option = getConfiguredMacroOption(getConfigMacros(config), scheme, macro)
    if (!option) continue
    if (macro.kind === 'actionOverride' && !isPrimitiveActionOption(macro, option.actions)) {
      const buttonId = Object.entries(bindings).find(([, action]) => action === macro.id)?.[0]
      if (buttonId) {
        actionOverrideSymbols.set(option.actions.map((action) => getEddienputActionNotation(scheme, action)).join(SIMULTANEOUS_INPUT_SEPARATOR), buttonId)
        overriddenActionIds.add(macro.id)
      }
      continue
    }
    if (keptMacros[macro.id]) continue
    const buttonId = Object.entries(bindings).find(([, action]) => action === option.id)?.[0]
    if (buttonId) { directConfigurableMacros.set(macro.id, buttonId); boundMacros.add(macro.id) }
  }
  const symbols = Object.fromEntries(Object.entries(config.Symbols ?? {}).filter(([key]) => !actionKeys.has(key) && !actionNotations.has(key) && !actionOverrideSymbols.has(key))) as Record<string, string>
  const macros = Object.fromEntries(Object.entries(getConfigMacros(config)).filter(([key]) => ![...boundMacros].some((macro) => !keptMacros[macro] && (key === macro || key === getHoldMacroKey(macro) || key === getReleaseMacroKey(macro))))) as Record<string, string>
  for (const button of CONTROLLER_BUTTONS) {
    const binding = actions.find((item) => item.key === bindings[button.id])
    if (binding && !overriddenActionIds.has(binding.key)) symbols[getEddienputActionNotation(scheme, binding.key)] = button.id
  }
  for (const [macro, buttonId] of directConfigurableMacros) symbols[macro] = buttonId
  for (const [actions, buttonId] of actionOverrideSymbols) symbols[actions] = buttonId
  return { ...config, Symbols: symbols, Macros: macros }
}
