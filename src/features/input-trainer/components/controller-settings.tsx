import { useMemo } from 'react'
import { bindControllerButton, getControllerButtonBindings } from '@/features/controller/bindings'
import { GamepadPanel, KeyboardBindings } from '@/features/controller/components/binding-panels'
import { LiveVirtualController } from '@/features/controller/components/live-virtual-controller'
import { DIRECTION_DISPLAY_STYLE, DIRECTION_DISPLAY_STYLE_LABELS } from '@/features/controller/direction-display-style'
import { useLiveInput } from '@/features/controller/use-live-input'
import { BindingSettings } from '@/features/training/components/binding-settings'
import { BINDING_LAYOUT } from '@/features/training/constants'
import { getBindingActions } from '@/features/training/game-bindings'
import { toSchemeId } from '@/features/training/types'
import { useGeneratorStore } from '@/store/generator-store'
import { DRILL_SIDES } from '../drill-options'
import { useTrainerControllers } from '../use-trainer-controllers'
import { useInputTrainer } from './input-trainer-context'
import { OptionGroup } from './option-fields'

const CONTROLLER_BINDINGS_TITLE_ID = 'controller-bindings-title'
const DIRECTION_STYLE_OPTIONS = Object.values(DIRECTION_DISPLAY_STYLE).map((id) => ({ id, label: DIRECTION_DISPLAY_STYLE_LABELS[id] }))

export function ControllerSettings() {
  const { game, scheme, settings: { side, directionStyle, controllerLayout, controllerNotation }, updateSettings, updateSearch } = useInputTrainer()
  const setSchemeId = useGeneratorStore((state) => state.setSchemeId)
  const { controllers, controls, bindings, onBindingsChange, resetBindings } = useTrainerControllers({ isPlaying: false })
  const liveInput = useLiveInput(controllers)
  const actions = useMemo(() => getBindingActions(scheme).filter(({ key }) => controls.some(({ id }) => id === key)), [controls, scheme])
  const panel = { controllers, controls, bindings }

  const selectScheme = (schemeId: string) => {
    controllers.cancelCapture()
    setSchemeId(game.id, toSchemeId(schemeId))
    updateSearch({ scheme: undefined })
  }

  return <>
    <section className="trainer-panel controller-display" aria-labelledby="controller-display-title">
      <h2 id="controller-display-title">Controller display</h2>
      <OptionGroup label="Direction display" options={DIRECTION_STYLE_OPTIONS} selected={[directionStyle]} onChange={(value) => updateSettings({ directionStyle: value })} />
      <LiveVirtualController gameId={game.id} scheme={scheme} facing={DRILL_SIDES[side].facing} input={liveInput} directionStyle={directionStyle} />
    </section>
    <section className="trainer-panel controller-settings" aria-labelledby={CONTROLLER_BINDINGS_TITLE_ID}>
      <h2 id={CONTROLLER_BINDINGS_TITLE_ID}>Bindings</h2>
      <BindingSettings
        headingId={CONTROLLER_BINDINGS_TITLE_ID}
        game={game}
        scheme={scheme}
        actions={actions}
        bindings={getControllerButtonBindings(bindings)}
        layout={controllerLayout}
        notation={controllerNotation}
        onSchemeChange={selectScheme}
        onNotationChange={(value) => updateSettings({ controllerNotation: value })}
        onLayoutChange={(value) => {
          controllers.cancelCapture()
          updateSettings({ controllerLayout: value })
        }}
        onBindingChange={(buttonId, action) => onBindingsChange(bindControllerButton(bindings, buttonId, action))}
        keyboardBindings={<KeyboardBindings {...panel} />}
      />
      {controllerLayout !== BINDING_LAYOUT.keyboard && <GamepadPanel {...panel} notation={controllerNotation} />}
      <button type="button" className="side-option trainer-reset" onClick={resetBindings}>Reset bindings</button>
    </section>
  </>
}
