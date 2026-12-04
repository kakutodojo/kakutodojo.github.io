import { GamePageLayout } from '../features/training/components/game-page-layout'
import { useGameRoute } from '../features/training/components/game-route-context'
import { GameSettingsPanel } from '../features/training/components/game-settings-panel'
import { usePageTitle } from '../lib/use-page-title'

function GameSettingsContent() {
  const { game, state } = useGameRoute()
  usePageTitle(`${game.shortName} settings`)

  return <>
    {state.gameConfig && state.remappedConfig && <GameSettingsPanel
      game={game}
      settings={{
        scheme: state.scheme,
        configPath: state.configPath,
        defaultPressLength: state.defaultPressLength,
        gameConfig: state.gameConfig,
        remappedConfig: state.remappedConfig,
        bindingActions: state.bindingActions,
        bindings: state.bindings,
        bindingLayout: state.bindingLayout,
        controllerNotation: state.controllerNotation,
        macroSelections: state.macroSelections,
        keptMacros: state.keptMacros,
        resetShortcut: state.resetShortcut,
      }}
      actions={{
        setDefaultPressLength: state.setDefaultPressLength,
        selectScheme: state.selectScheme,
        setControllerNotation: state.setControllerNotation,
        setBindingLayout: state.setBindingLayout,
        updateBinding: state.updateBinding,
        setMacroSelection: state.setMacroSelection,
        setKeptMacro: state.setKeptMacro,
        setResetShortcut: state.setResetShortcut,
        restoreSchemeSettings: state.restoreSchemeSettings,
      }}
    />}
  </>
}

export function GameSettingsPage() {
  return <GamePageLayout settingsOnly><GameSettingsContent /></GamePageLayout>
}
