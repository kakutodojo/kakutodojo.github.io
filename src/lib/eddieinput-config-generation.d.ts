type EddienputConfigSource = { Symbols?: Record<string, string>; Macros?: Record<string, string> }
type BindableActionDefinition = string | { id: string; notation?: string }
type InputSchemeDefaults = { bindableActions?: BindableActionDefinition[]; defaultBindings: { default: Record<string, string> } }

export const SIMULTANEOUS_INPUT_SEPARATOR: '+'
export const CONFIGURABLE_MACRO_KIND: { readonly macro: 'macro'; readonly actionOverride: 'actionOverride' }
export function getBindableActionId(action: BindableActionDefinition): string
export function getEddienputActionNotation(scheme: Pick<InputSchemeDefaults, 'bindableActions'>, actionId: string): string
export function getOrderedEddienputMacroEntries(macros: Record<string, string>): [string, string][]
export function stringifyEddienputConfig<Config extends EddienputConfigSource>(config: Config): string
export function getDefaultEddienputConfig<Config extends EddienputConfigSource>(config: Config, scheme: InputSchemeDefaults): Config & { Symbols: Record<string, string> }
