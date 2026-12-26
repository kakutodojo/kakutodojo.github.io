import { Trans } from '@lingui/react'
import { CONFIGURABLE_MACRO_KIND, SIMULTANEOUS_INPUT_SEPARATOR } from '@/lib/eddieinput-config-generation.js'
import { getConfiguredMacroOption, getConfigMacros } from '../game-config-macros'
import type { EddienputConfiguration, InputScheme } from '../types'

type ConfigurableMacrosProps = {
  scheme: InputScheme
  gameConfig: EddienputConfiguration
  selections: Record<string, string>
  keptMacros: Record<string, boolean>
  onSelectionChange: (macroId: string, optionId: string) => void
  onKeepChange: (macroId: string, keep: boolean) => void
}

export function ConfigurableMacros({ scheme, gameConfig, selections, keptMacros, onSelectionChange, onKeepChange }: ConfigurableMacrosProps) {
  const configMacros = getConfigMacros(gameConfig)

  return (
    <fieldset className="configurable-macros">
      <legend><Trans id="training.macros.title" /></legend>
      {(scheme.configurableMacros?.length ?? 0) > 0 ? scheme.configurableMacros?.map((macro) => {
        const selectedOption = getConfiguredMacroOption(configMacros, scheme, macro, selections[macro.id])?.id

        return <div className="configurable-macro" key={macro.id}>
          <label>
            {macro.label ?? macro.id}
            <select value={selectedOption} onChange={(event) => onSelectionChange(macro.id, event.target.value)}>
              {macro.options.map((option) => <option key={option.id} value={option.id}>{option.label ?? option.actions.join(SIMULTANEOUS_INPUT_SEPARATOR)}</option>)}
            </select>
          </label>
          {macro.kind !== CONFIGURABLE_MACRO_KIND.actionOverride && <label className="keep-macro"><input type="checkbox" checked={keptMacros[macro.id] ?? false} onChange={(event) => onKeepChange(macro.id, event.target.checked)} /><Trans id="training.macros.keep" /></label>}
        </div>
      }) : <p className="no-configurable-macros"><Trans id="training.macros.empty" /></p>}
    </fieldset>
  )
}
