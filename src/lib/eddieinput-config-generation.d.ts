type EddienputConfigSource = { Symbols?: Record<string, string> }
type BindableActionDefinition = string | { id: string; notation?: string }
type InputSchemeDefaults = { bindableActions?: BindableActionDefinition[]; defaultBindings: { default: Record<string, string> } }

export function getEddienputActionNotation(scheme: Pick<InputSchemeDefaults, 'bindableActions'>, actionId: string): string
export function getDefaultEddienputConfig<Config extends EddienputConfigSource>(config: Config, scheme: InputSchemeDefaults): Config & { Symbols: Record<string, string> }
