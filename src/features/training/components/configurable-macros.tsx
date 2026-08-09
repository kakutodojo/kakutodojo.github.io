import { getConfigMacros } from '../game-config-macros'
import { SIMULTANEOUS_INPUT_SEPARATOR } from '../../../lib/eddieinput'
import type { EddienputConfig, InputScheme } from '../types'

type ConfigurableMacrosProps = {
  scheme: InputScheme
  gameConfig: EddienputConfig
  selections: Record<string, string>
  keptMacros: Record<string, boolean>
  onSelectionChange: (macroId: string, optionId: string) => void
  onKeepChange: (macroId: string, keep: boolean) => void
}

export function ConfigurableMacros({ scheme, gameConfig, selections, keptMacros, onSelectionChange, onKeepChange }: ConfigurableMacrosProps) {
  const configMacros = getConfigMacros(gameConfig)

  return (
    <fieldset className="configurable-macros">
      <legend>Configurable macros</legend>
      {(scheme.configurableMacros?.length ?? 0) > 0 ? scheme.configurableMacros?.map((macro) => {
        const selectedOption = selections[macro.id]
          ?? macro.options.find((option) => option.actions.join(SIMULTANEOUS_INPUT_SEPARATOR) === configMacros[macro.id])?.id
          ?? macro.options[0]?.id

        return <div className="configurable-macro" key={macro.id}>
          <label>
            {macro.id}
            <select value={selectedOption} onChange={(event) => onSelectionChange(macro.id, event.target.value)}>
              {macro.options.map((option) => <option key={option.id} value={option.id}>{option.actions.join(SIMULTANEOUS_INPUT_SEPARATOR)}</option>)}
            </select>
          </label>
          <label className="keep-macro"><input type="checkbox" checked={keptMacros[macro.id] ?? false} onChange={(event) => onKeepChange(macro.id, event.target.checked)} />Keep as macro</label>
        </div>
      }) : <p className="no-configurable-macros">No configurable macros for this scheme.</p>}
    </fieldset>
  )
}
