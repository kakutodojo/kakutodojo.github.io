import { BindingSettings } from './binding-settings'
import { ConfigurableMacros } from './configurable-macros'
import { GameConfigActions } from './game-config-actions'
import { ResetShortcutSettings } from './reset-shortcut-settings'
import { PreviewSettings } from './preview-settings'
import { preventNumberInputScroll } from '../prevent-number-input-scroll'
import type { BindingAction, BindingLayout, ControllerNotation, EddienputConfiguration, Game, InputScheme, ResetShortcutSelection } from '../types'

type GameSettingsPanelProps = {
  game: Game
  settings: GameSettings
  actions: GameSettingsActions
}

type GameSettings = {
  scheme: InputScheme
  configPath: string
  defaultPressLength: number
  gameConfig: EddienputConfiguration
  remappedConfig: EddienputConfiguration
  bindingActions: BindingAction[]
  bindings: Record<string, string>
  bindingLayout: BindingLayout
  controllerNotation: ControllerNotation
  macroSelections: Record<string, string>
  keptMacros: Record<string, boolean>
  resetShortcut: ResetShortcutSelection
}

type GameSettingsActions = {
  setBindingLayout: (layout: BindingLayout) => void
  setControllerNotation: (notation: ControllerNotation) => void
  setDefaultPressLength: (value: number) => void
  setKeptMacro: (macroId: string, keep: boolean) => void
  setMacroSelection: (macroId: string, optionId: string) => void
  setResetShortcut: (update: Partial<ResetShortcutSelection>) => void
  selectScheme: (schemeId: string) => void
  restoreSchemeSettings: () => void
  updateBinding: (buttonId: string, action: string) => void
}

export function GameSettingsPanel({ game, settings, actions }: GameSettingsPanelProps) {
  return <>
    <label className="default-press-length game-setting-control">
      Default press length
      <input type="number" min="1" max="8" step="1" value={settings.defaultPressLength} onWheel={preventNumberInputScroll} onChange={(event) => actions.setDefaultPressLength(Number.parseInt(event.target.value, 10) || 1)} />
      <span>{settings.defaultPressLength === 1 ? 'frame' : 'frames'}</span>
    </label>
    <section className="game-config">
      <BindingSettings game={game} scheme={settings.scheme} actions={settings.bindingActions} bindings={settings.bindings} layout={settings.bindingLayout} notation={settings.controllerNotation} onSchemeChange={actions.selectScheme} onNotationChange={actions.setControllerNotation} onLayoutChange={actions.setBindingLayout} onBindingChange={actions.updateBinding} />
      <ResetShortcutSettings scheme={settings.scheme} actions={settings.bindingActions} notation={settings.controllerNotation} bindings={settings.bindings} value={settings.resetShortcut} onChange={actions.setResetShortcut} />
      <ConfigurableMacros scheme={settings.scheme} gameConfig={settings.gameConfig} selections={settings.macroSelections} keptMacros={settings.keptMacros} onSelectionChange={actions.setMacroSelection} onKeepChange={actions.setKeptMacro} />
      <PreviewSettings />
      <GameConfigActions game={game} scheme={settings.scheme} configPath={settings.configPath} config={settings.remappedConfig} onRestore={actions.restoreSchemeSettings} />
    </section>
  </>
}
