import { BindingButton } from './binding-button'
import { CONTROLLER_BUTTONS_BY_ID, type BindingLayoutProps } from './binding-layout-utils'

export function WasdBindingLayout({ actions, bindings, onChange }: BindingLayoutProps) {
  const buttons = CONTROLLER_BUTTONS_BY_ID
  return <div className="wasd-binding-layout" aria-label="WASD button layout">
    <BindingButton actions={actions} bindings={bindings} button={buttons.BtnBack} className="wasd-binding-select" onChange={onChange} /><BindingButton actions={actions} bindings={bindings} button={buttons.BtnStart} className="wasd-binding-start" onChange={onChange} />
    <span className="wasd-direction wasd-direction-left">←</span><span className="wasd-direction wasd-direction-down">↓</span><span className="wasd-direction wasd-direction-right">→</span>
    <BindingButton actions={actions} bindings={bindings} button={buttons.BtnX} className="wasd-binding-x" onChange={onChange} /><BindingButton actions={actions} bindings={bindings} button={buttons.BtnY} className="wasd-binding-y" onChange={onChange} /><BindingButton actions={actions} bindings={bindings} button={buttons.BtnShoulderR} className="wasd-binding-rb" onChange={onChange} /><BindingButton actions={actions} bindings={bindings} button={buttons.BtnShoulderL} className="wasd-binding-lb" onChange={onChange} />
    <BindingButton actions={actions} bindings={bindings} button={buttons.BtnA} className="wasd-binding-a" onChange={onChange} /><BindingButton actions={actions} bindings={bindings} button={buttons.BtnB} className="wasd-binding-b" onChange={onChange} /><BindingButton actions={actions} bindings={bindings} button={buttons.TriggerR} className="wasd-binding-rt" onChange={onChange} /><BindingButton actions={actions} bindings={bindings} button={buttons.TriggerL} className="wasd-binding-lt" onChange={onChange} />
    <BindingButton actions={actions} bindings={bindings} button={buttons.BtnThumbL} className="wasd-binding-ls" onChange={onChange} /><span className="wasd-direction wasd-direction-up">↑</span><BindingButton actions={actions} bindings={bindings} button={buttons.BtnThumbR} className="wasd-binding-rs" onChange={onChange} />
  </div>
}
