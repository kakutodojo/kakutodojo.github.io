import { Trans, useLingui } from '@lingui/react'
import { LanguageSetting } from '@/components/language-setting'
import { ThemeSetting } from '@/components/theme-setting'
import { formatFrameUnit } from '@/i18n/format'
import { BindingSettings } from './binding-settings'
import { ConfigurableMacros } from './configurable-macros'
import { GameConfigActions } from './game-config-actions'
import { ResetShortcutSettings } from './reset-shortcut-settings'
import { PreviewSettings } from './preview-settings'
import { MAX_PRESS_LENGTH_FRAMES, MIN_PRESS_LENGTH_FRAMES } from '../constants'
import { getPositiveInteger } from '../positive-integer'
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
  const { i18n } = useLingui()
  return <>
    <LanguageSetting />
    <ThemeSetting />
    <label className="default-press-length setting-row">
      <Trans id="training.gameSettings.defaultPressLength" />
      <input type="number" min={MIN_PRESS_LENGTH_FRAMES} max={MAX_PRESS_LENGTH_FRAMES} value={settings.defaultPressLength} onWheel={preventNumberInputScroll} onChange={(event) => actions.setDefaultPressLength(getPositiveInteger(event.target.value))} />
      <span>{formatFrameUnit(i18n, settings.defaultPressLength)}</span>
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
