import { BindingStyleContext, ControllerNotationContext, GamepadBindingLayout, LeverlessBindingLayout, StickBindingLayout, WasdBindingLayout } from './binding-layouts'
import { BINDING_LAYOUT, BINDING_LAYOUT_LABELS, BINDING_LAYOUTS, CONTROLLER_NOTATION_LABELS, CONTROLLER_NOTATIONS } from '../constants'
import type { ComponentType } from 'react'
import type { BindingAction, BindingLayout, ControllerNotation, Game, InputScheme } from '../types'

type BindingLayoutComponentProps = {
  actions: BindingAction[]
  bindings: Record<string, string>
  onChange: (buttonId: string, action: string) => void
}

const BINDING_LAYOUT_COMPONENTS: Record<BindingLayout, ComponentType<BindingLayoutComponentProps>> = {
  [BINDING_LAYOUT.gamepad]: GamepadBindingLayout,
  [BINDING_LAYOUT.wasd]: WasdBindingLayout,
  [BINDING_LAYOUT.stick]: StickBindingLayout,
  [BINDING_LAYOUT.leverless]: LeverlessBindingLayout,
  [BINDING_LAYOUT.keyboard]: LeverlessBindingLayout,
}
const BINDING_LAYOUT_OPTION_CLASS = 'binding-layout-option'
const SELECTED_BINDING_LAYOUT_OPTION_CLASS = `${BINDING_LAYOUT_OPTION_CLASS} selected`

type BindingSettingsProps = {
  game: Game
  scheme: InputScheme
  actions: BindingAction[]
  bindings: Record<string, string>
  layout: BindingLayout
  notation: ControllerNotation
  onSchemeChange: (schemeId: string) => void
  onNotationChange: (notation: ControllerNotation) => void
  onLayoutChange: (layout: BindingLayout) => void
  onBindingChange: (buttonId: string, action: string) => void
}

export function BindingSettings({ game, scheme, actions, bindings, layout, notation, onSchemeChange, onNotationChange, onLayoutChange, onBindingChange }: BindingSettingsProps) {
  const BindingLayoutComponent = BINDING_LAYOUT_COMPONENTS[layout]

  return (
    <fieldset className="binding-remap">
      <legend>Button bindings</legend>
      <div className="binding-remap-controls">
        {(game.inputSchemes?.length ?? 0) > 1 && <div className="game-setting-control">
          <span>Control scheme</span>
          <div className="binding-layout-toggle" aria-label="Control scheme">
            {game.inputSchemes?.map((item) => <button className={scheme.id === item.id ? SELECTED_BINDING_LAYOUT_OPTION_CLASS : BINDING_LAYOUT_OPTION_CLASS} key={item.id} type="button" onClick={() => onSchemeChange(item.id)}>
              {item.icon && <span className="control-scheme-icon" style={{ color: item.color }}>{item.icon}</span>}
              {item.name}
            </button>)}
          </div>
        </div>}
        <div className="controller-notation-setting">
          <span>Notation</span>
          <div className="binding-layout-toggle" aria-label="Controller notation">
            {CONTROLLER_NOTATIONS.map((item) => <button className={notation === item ? SELECTED_BINDING_LAYOUT_OPTION_CLASS : BINDING_LAYOUT_OPTION_CLASS} key={item} type="button" onClick={() => onNotationChange(item)}>
              {CONTROLLER_NOTATION_LABELS[item]}
            </button>)}
          </div>
        </div>
      </div>
      <div className="binding-layout-setting">
        <span>Controller</span>
        <div className="binding-layout-toggle" aria-label="Binding layout">
          {BINDING_LAYOUTS.map((item) => <button className={layout === item ? SELECTED_BINDING_LAYOUT_OPTION_CLASS : BINDING_LAYOUT_OPTION_CLASS} key={item} type="button" disabled={item === BINDING_LAYOUT.keyboard} onClick={() => onLayoutChange(item)}>
            {BINDING_LAYOUT_LABELS[item]}
          </button>)}
        </div>
      </div>
      <ControllerNotationContext.Provider value={notation}>
        <BindingStyleContext.Provider value={{ gameId: game.id, styleId: scheme.styleId ?? scheme.id }}>
          <div className={`binding-layout binding-layout-${layout}`} aria-label={`${layout} button layout`}>
            <BindingLayoutComponent actions={actions} bindings={bindings} onChange={onBindingChange} />
          </div>
        </BindingStyleContext.Provider>
      </ControllerNotationContext.Provider>
    </fieldset>
  )
}
