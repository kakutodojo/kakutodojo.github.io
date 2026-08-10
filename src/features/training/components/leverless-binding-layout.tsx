import { BindingButton } from './binding-button'
import { BindingButtonGroup } from './binding-button-group'
import { CONTROLLER_BUTTONS_BY_ID, type BindingLayoutProps } from './binding-layout-utils'

export function LeverlessBindingLayout({ actions, bindings, onChange }: BindingLayoutProps) {
  const buttons = CONTROLLER_BUTTONS_BY_ID
  return <div className="leverless-binding-layout" aria-label="Leverless button layout">
    <BindingButtonGroup group="center">
      <BindingButton actions={actions} bindings={bindings} button={buttons.BtnBack} className="leverless-binding-select" onChange={onChange} /><BindingButton actions={actions} bindings={bindings} button={buttons.BtnStart} className="leverless-binding-start" onChange={onChange} />
    </BindingButtonGroup>
    <BindingButtonGroup group="direction">
      <span className="leverless-direction leverless-direction-left">←</span><span className="leverless-direction leverless-direction-down">↓</span><span className="leverless-direction leverless-direction-right">→</span>
    </BindingButtonGroup>
    <BindingButtonGroup group="actions">
      <BindingButton actions={actions} bindings={bindings} button={buttons.BtnX} className="leverless-binding-x" onChange={onChange} /><BindingButton actions={actions} bindings={bindings} button={buttons.BtnY} className="leverless-binding-y" onChange={onChange} /><BindingButton actions={actions} bindings={bindings} button={buttons.BtnShoulderR} className="leverless-binding-rb" onChange={onChange} /><BindingButton actions={actions} bindings={bindings} button={buttons.BtnShoulderL} className="leverless-binding-lb" onChange={onChange} />
      <BindingButton actions={actions} bindings={bindings} button={buttons.BtnA} className="leverless-binding-a" onChange={onChange} /><BindingButton actions={actions} bindings={bindings} button={buttons.BtnB} className="leverless-binding-b" onChange={onChange} /><BindingButton actions={actions} bindings={bindings} button={buttons.TriggerR} className="leverless-binding-rt" onChange={onChange} /><BindingButton actions={actions} bindings={bindings} button={buttons.TriggerL} className="leverless-binding-lt" onChange={onChange} />
    </BindingButtonGroup>
    <BindingButtonGroup group="other">
      <BindingButton actions={actions} bindings={bindings} button={buttons.BtnThumbL} className="leverless-binding-ls" onChange={onChange} /><span className="leverless-direction leverless-direction-up">↑</span><BindingButton actions={actions} bindings={bindings} button={buttons.BtnThumbR} className="leverless-binding-rs" onChange={onChange} />
    </BindingButtonGroup>
  </div>
}
