export function getEddienputActionNotation(scheme, actionId) {
  const definition = scheme.bindableActions?.find((action) => (
    typeof action === 'string' ? action === actionId : action.id === actionId
  ))
  return typeof definition === 'object' && definition.notation !== undefined
    ? definition.notation
    : actionId
}

export function getDefaultEddienputConfig(config, scheme) {
  const defaultSymbols = Object.fromEntries(Object.entries(scheme.defaultBindings.default).map(([buttonId, action]) => [getEddienputActionNotation(scheme, action), buttonId]))
  return { ...config, Symbols: { ...defaultSymbols, ...config.Symbols } }
}
