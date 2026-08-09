import { CONTROLLER_BUTTONS } from './constants'
import { getConfigMacros, getHoldMacroKey, getReleaseMacroKey } from './game-config-macros'
import { SIMULTANEOUS_INPUT_SEPARATOR } from '../../lib/eddieinput'
import type { BindingAction, EddienputConfig, InputScheme } from './types'

export function getBindingActions(scheme: InputScheme) {
  return scheme.bindableActions.map((action): BindingAction => {
    if (typeof action === 'string') return { key: action, label: action, selectionLabel: action }
    return {
      key: action.id,
      label: action.id,
      selectionLabel: action.label,
      ...(action.fallbackMacros === undefined ? {} : { fallbackMacros: action.fallbackMacros }),
    }
  })
}

export function getDefaultBindings(actions: BindingAction[], config: EddienputConfig) {
  const symbols = config.Symbols ?? {}
  const actionKeys = new Set(actions.map((action) => action.key))
  return CONTROLLER_BUTTONS.reduce<Record<string, string>>((bindings, button) => {
    const symbol = Object.entries(symbols).find(([key, value]) => actionKeys.has(key) && value === button.id)?.[0]
    const action = actions.find((item) => item.key === symbol)?.key
    if (action) bindings[button.id] = action
    return bindings
  }, {})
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
  const boundMacros = new Set<string>(Object.values(bindings).flatMap((action) => (
    actions.find((binding) => binding.key === action)?.fallbackMacros ?? []
  )))
  const directConfigurableMacros = new Map<string, string>()
  for (const macro of scheme.configurableMacros ?? []) {
    const option = macro.options.find((item) => item.actions.join(SIMULTANEOUS_INPUT_SEPARATOR) === getConfigMacros(config)[macro.id])
    if (!option || keptMacros[macro.id]) continue
    const buttonId = Object.entries(bindings).find(([, action]) => action === option.id)?.[0]
    if (buttonId) { directConfigurableMacros.set(macro.id, buttonId); boundMacros.add(macro.id) }
  }
  const symbols = Object.fromEntries(Object.entries(config.Symbols ?? {}).filter(([key]) => !actionKeys.has(key))) as Record<string, string>
  const macros = Object.fromEntries(Object.entries(getConfigMacros(config)).filter(([key]) => ![...boundMacros].some((macro) => !keptMacros[macro] && (key === macro || key === getHoldMacroKey(macro) || key === getReleaseMacroKey(macro))))) as Record<string, string>
  for (const button of CONTROLLER_BUTTONS) {
    const binding = actions.find((item) => item.key === bindings[button.id])
    if (binding) symbols[binding.key] = button.id
  }
  for (const [macro, buttonId] of directConfigurableMacros) symbols[macro] = buttonId
  return { ...config, Symbols: symbols, Macros: macros }
}
