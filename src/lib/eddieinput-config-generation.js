export const SIMULTANEOUS_INPUT_SEPARATOR = '+'
export const CONFIGURABLE_MACRO_KIND = { macro: 'macro', actionOverride: 'actionOverride' }

export function getBindableActionId(action) {
  return typeof action === 'string' ? action : action.id
}

export function getEddienputActionNotation(scheme, actionId) {
  const definition = scheme.bindableActions?.find((action) => getBindableActionId(action) === actionId)
  return typeof definition === 'object' && definition.notation !== undefined
    ? definition.notation
    : actionId
}

const JSON_INDENTATION = 2
const MACRO_ENTRY_DEPTH = 2
const JSON_PROPERTY_INDENT = ' '.repeat(JSON_INDENTATION)
const MACRO_ENTRY_INDENT = JSON_PROPERTY_INDENT.repeat(MACRO_ENTRY_DEPTH)
const MACROS_PLACEHOLDER = '__dojo_eddienput_macros__'

// Eddienput replaces macros in file order, so longer names must precede their substrings.
export function getOrderedEddienputMacroEntries(macros) {
  return Object.entries(macros).sort(([first], [second]) => second.length - first.length)
}

// Serialize macros separately because JSON.stringify puts integer-like keys first.
export function stringifyEddienputConfig(config) {
  if (config.Macros === undefined) return `${JSON.stringify(config, null, JSON_INDENTATION)}\n`
  const entries = getOrderedEddienputMacroEntries(config.Macros)
    .map(([name, value]) => `${MACRO_ENTRY_INDENT}${JSON.stringify(name)}: ${JSON.stringify(value)}`)
  const macros = entries.length === 0 ? '{}' : `{\n${entries.join(',\n')}\n${JSON_PROPERTY_INDENT}}`
  const json = JSON.stringify({ ...config, Macros: MACROS_PLACEHOLDER }, null, JSON_INDENTATION)
  return `${json.replace(JSON.stringify(MACROS_PLACEHOLDER), () => macros)}\n`
}

export function getDefaultEddienputConfig(config, scheme) {
  const defaultSymbols = Object.fromEntries(Object.entries(scheme.defaultBindings.default).map(([buttonId, action]) => [getEddienputActionNotation(scheme, action), buttonId]))
  return { ...config, Symbols: { ...defaultSymbols, ...config.Symbols } }
}
