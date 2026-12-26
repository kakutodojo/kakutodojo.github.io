import { useLingui } from '@lingui/react'
import { BindingButton } from './binding-button'
import { BindingButtonGroup } from './binding-button-group'
import { CONTROLLER_BUTTONS_BY_ID, type BindingLayoutProps } from './binding-layout-utils'

export function StickBindingLayout({ actions, bindings, onChange }: BindingLayoutProps) {
  const { i18n } = useLingui()
  const buttons = CONTROLLER_BUTTONS_BY_ID
  return <div className="stick-binding-layout">
    <BindingButtonGroup group="center">
      <BindingButton actions={actions} bindings={bindings} button={buttons.BtnBack} className="stick-binding-select" onChange={onChange} /><BindingButton actions={actions} bindings={bindings} button={buttons.BtnStart} className="stick-binding-start" onChange={onChange} />
    </BindingButtonGroup>
    <BindingButtonGroup group="direction">
      <span className="stick-icon" aria-label={i18n.t('training.bindings.analogStick')} />
    </BindingButtonGroup>
    <BindingButtonGroup group="actions">
      <BindingButton actions={actions} bindings={bindings} button={buttons.BtnX} className="stick-binding-x" onChange={onChange} /><BindingButton actions={actions} bindings={bindings} button={buttons.BtnY} className="stick-binding-y" onChange={onChange} /><BindingButton actions={actions} bindings={bindings} button={buttons.BtnShoulderR} className="stick-binding-rb" onChange={onChange} /><BindingButton actions={actions} bindings={bindings} button={buttons.BtnShoulderL} className="stick-binding-lb" onChange={onChange} />
      <BindingButton actions={actions} bindings={bindings} button={buttons.BtnA} className="stick-binding-a" onChange={onChange} /><BindingButton actions={actions} bindings={bindings} button={buttons.BtnB} className="stick-binding-b" onChange={onChange} /><BindingButton actions={actions} bindings={bindings} button={buttons.TriggerR} className="stick-binding-rt" onChange={onChange} /><BindingButton actions={actions} bindings={bindings} button={buttons.TriggerL} className="stick-binding-lt" onChange={onChange} />
    </BindingButtonGroup>
    <BindingButtonGroup group="other">
      <BindingButton actions={actions} bindings={bindings} button={buttons.BtnThumbL} className="stick-binding-ls" onChange={onChange} /><BindingButton actions={actions} bindings={bindings} button={buttons.BtnThumbR} className="stick-binding-rs" onChange={onChange} />
    </BindingButtonGroup>
  </div>
}
