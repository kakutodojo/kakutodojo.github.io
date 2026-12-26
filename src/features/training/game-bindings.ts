import { CONTROLLER_BUTTONS, DEFAULT_BINDING_PROFILE } from './constants'
import { getConfiguredMacroOption, getConfigMacros, isPrimitiveActionOption } from './game-config-macros'
import { getHeldInput, getReleasedInput, SIMULTANEOUS_INPUT_SEPARATOR } from '@/lib/eddieinput'
import { CONFIGURABLE_MACRO_KIND, getBindableActionId, getEddienputActionNotation } from '@/lib/eddieinput-config-generation.js'
import type { BindingAction, BindingLayout, EddienputConfiguration, InputScheme, ResetShortcutSelection } from './types'

const RESET_BUTTON_SYMBOL = 'RESET_BUTTON'

const RESET_SHORTCUT_ISSUE = {
  sameAsModifier: 'sameAsModifier',
  boundWithoutModifier: 'boundWithoutModifier',
} as const

type ResetShortcutIssue = typeof RESET_SHORTCUT_ISSUE[keyof typeof RESET_SHORTCUT_ISSUE]

const actionNotationLabelsCache = new WeakMap<InputScheme, Record<string, string>>()

export function getBindingActions(scheme: InputScheme) {
  const hiddenAction = scheme.resetShortcut ? scheme.resetAction : undefined
  return scheme.bindableActions
    .filter((action) => getBindableActionId(action) !== hiddenAction)
    .map((action): BindingAction => {
      if (typeof action === 'string') return { key: action, label: action, selectionLabel: action }
      return {
        key: action.id,
        label: action.bindingLabel ?? action.label,
        selectionLabel: action.label,
        ...(action.compactLabel === undefined ? {} : { compactLabel: action.compactLabel }),
        ...(action.labelActions === undefined ? {} : { labelActions: action.labelActions }),
        ...(action.fallbackMacros === undefined ? {} : { fallbackMacros: action.fallbackMacros }),
      }
    })
}

export function getActionNotationLabels(scheme: InputScheme): Record<string, string> {
  let labels = actionNotationLabelsCache.get(scheme)
  if (!labels) {
    labels = Object.fromEntries(scheme.bindableActions.map((action) => {
      const actionId = getBindableActionId(action)
      return [actionId, getEddienputActionNotation(scheme, actionId)]
    }))
    actionNotationLabelsCache.set(scheme, labels)
  }
  return labels
}

export function getBoundButtonId(bindings: Record<string, string>, actionId: string) {
  return Object.entries(bindings).find(([, action]) => action === actionId)?.[0]
}

export function getDefaultBindings(actions: readonly Pick<BindingAction, 'key'>[], scheme: InputScheme, layout: BindingLayout) {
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

export function getResetShortcutIssue(scheme: InputScheme, bindings: Record<string, string>, shortcut: ResetShortcutSelection): ResetShortcutIssue | undefined {
  if (!scheme.resetShortcut || !shortcut.buttonId) return undefined
  if (!shortcut.useFunctionModifier) return bindings[shortcut.buttonId] === undefined ? undefined : RESET_SHORTCUT_ISSUE.boundWithoutModifier
  return getBoundButtonId(bindings, scheme.resetShortcut.functionModifier) === shortcut.buttonId ? RESET_SHORTCUT_ISSUE.sameAsModifier : undefined
}

export function isResetAvailable(scheme: InputScheme, bindings: Record<string, string>, shortcut: ResetShortcutSelection) {
  if (!scheme.resetAction) return false
  if (!scheme.resetShortcut) return Object.values(bindings).includes(scheme.resetAction)
  if (!shortcut.buttonId) return false
  if (shortcut.useFunctionModifier && getBoundButtonId(bindings, scheme.resetShortcut.functionModifier) === undefined) return false
  return getResetShortcutIssue(scheme, bindings, shortcut) === undefined
}

export function getRemappedConfig(config: EddienputConfiguration, scheme: InputScheme, actions: BindingAction[], bindings: Record<string, string>, keptMacros: Record<string, boolean>, resetShortcut?: ResetShortcutSelection) {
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
    if (macro.kind === CONFIGURABLE_MACRO_KIND.actionOverride && !isPrimitiveActionOption(macro, option.actions)) {
      const buttonId = getBoundButtonId(bindings, macro.id)
      if (buttonId) {
        actionOverrideSymbols.set(option.actions.map((action) => getEddienputActionNotation(scheme, action)).join(SIMULTANEOUS_INPUT_SEPARATOR), buttonId)
        overriddenActionIds.add(macro.id)
      }
      continue
    }
    if (keptMacros[macro.id]) continue
    const buttonId = getBoundButtonId(bindings, option.id)
    if (buttonId) { directConfigurableMacros.set(macro.id, buttonId); boundMacros.add(macro.id) }
  }
  const symbols = Object.fromEntries(Object.entries(config.Symbols ?? {}).filter(([key]) => !actionKeys.has(key) && !actionNotations.has(key) && !actionOverrideSymbols.has(key))) as Record<string, string>
  const macros = Object.fromEntries(Object.entries(getConfigMacros(config)).filter(([key]) => ![...boundMacros].some((macro) => !keptMacros[macro] && (key === macro || key === getHeldInput(macro) || key === getReleasedInput(macro))))) as Record<string, string>
  for (const button of CONTROLLER_BUTTONS) {
    const binding = actions.find((item) => item.key === bindings[button.id])
    if (binding && !overriddenActionIds.has(binding.key)) symbols[getEddienputActionNotation(scheme, binding.key)] = button.id
  }
  for (const [macro, buttonId] of directConfigurableMacros) symbols[macro] = buttonId
  for (const [actions, buttonId] of actionOverrideSymbols) symbols[actions] = buttonId
  if (scheme.resetAction !== undefined && scheme.resetShortcut !== undefined && resetShortcut && isResetAvailable(scheme, bindings, resetShortcut)) {
    const resetNotation = getEddienputActionNotation(scheme, scheme.resetAction)
    const modifierNotation = getEddienputActionNotation(scheme, scheme.resetShortcut.functionModifier)
    delete symbols[resetNotation]
    symbols[RESET_BUTTON_SYMBOL] = resetShortcut.buttonId
    macros[resetNotation] = resetShortcut.useFunctionModifier ? [modifierNotation, RESET_BUTTON_SYMBOL].join(SIMULTANEOUS_INPUT_SEPARATOR) : RESET_BUTTON_SYMBOL
  }
  return { ...config, Symbols: symbols, Macros: macros }
}
