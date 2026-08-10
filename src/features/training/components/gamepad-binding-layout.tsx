import { BindingButton } from './binding-button'
import { BindingButtonGroup } from './binding-button-group'
import { CONTROLLER_BUTTONS_BY_ID, type BindingLayoutProps } from './binding-layout-utils'

const DIRECTIONS = [
  { id: 'ul', symbol: '↖' }, { id: 'u', symbol: '↑' }, { id: 'ur', symbol: '↗' },
  { id: 'l', symbol: '←' }, { id: 'r', symbol: '→' },
  { id: 'dl', symbol: '↙' }, { id: 'd', symbol: '↓' }, { id: 'dr', symbol: '↘' },
]

export function ControllerBindingLayout({ actions, bindings, onChange }: BindingLayoutProps) {
  const buttons = CONTROLLER_BUTTONS_BY_ID
  return <div className="gamepad-binding-layout" aria-label="Gamepad button layout">
    <span className="gamepad-shoulder-group gamepad-shoulder-group-left" aria-hidden="true" /><span className="gamepad-shoulder-group gamepad-shoulder-group-right" aria-hidden="true" />
    <BindingButtonGroup group="shoulders">
      <BindingButton actions={actions} bindings={bindings} button={buttons.TriggerL} className="gamepad-binding-lt" onChange={onChange} /><BindingButton actions={actions} bindings={bindings} button={buttons.BtnShoulderL} className="gamepad-binding-lb" onChange={onChange} /><BindingButton actions={actions} bindings={bindings} button={buttons.BtnShoulderR} className="gamepad-binding-rb" onChange={onChange} /><BindingButton actions={actions} bindings={bindings} button={buttons.TriggerR} className="gamepad-binding-rt" onChange={onChange} />
    </BindingButtonGroup>
    <BindingButtonGroup group="center">
      <BindingButton actions={actions} bindings={bindings} button={buttons.BtnBack} className="gamepad-binding-select" onChange={onChange} /><BindingButton actions={actions} bindings={bindings} button={buttons.BtnStart} className="gamepad-binding-start" onChange={onChange} />
    </BindingButtonGroup>
    <BindingButtonGroup group="primary">
      <div className="gamepad-dpad">
        {DIRECTIONS.map((direction) => <span className={`gamepad-direction gamepad-direction-${direction.id}`} key={direction.id}>{direction.symbol}</span>)}
      </div>
      <BindingButton actions={actions} bindings={bindings} button={buttons.BtnX} className="gamepad-binding-x" onChange={onChange} /><BindingButton actions={actions} bindings={bindings} button={buttons.BtnY} className="gamepad-binding-y" onChange={onChange} /><BindingButton actions={actions} bindings={bindings} button={buttons.BtnA} className="gamepad-binding-a" onChange={onChange} /><BindingButton actions={actions} bindings={bindings} button={buttons.BtnB} className="gamepad-binding-b" onChange={onChange} />
    </BindingButtonGroup>
    <BindingButtonGroup group="other">
      <BindingButton actions={actions} bindings={bindings} button={buttons.BtnThumbL} className="gamepad-binding-ls" onChange={onChange} /><BindingButton actions={actions} bindings={bindings} button={buttons.BtnThumbR} className="gamepad-binding-rs" onChange={onChange} />
    </BindingButtonGroup>
  </div>
}
