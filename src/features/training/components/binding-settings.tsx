import { msg } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react'
import { BindingStyleContext, ControllerNotationContext, GamepadBindingLayout, LeverlessBindingLayout, StickBindingLayout, WasdBindingLayout } from './binding-layouts'
import { ToggleGroup } from './toggle-group'
import { BINDING_LAYOUT, BINDING_LAYOUTS, CONTROLLER_NOTATION_LABELS, CONTROLLER_NOTATIONS } from '../constants'
import type { ComponentType, ReactNode } from 'react'
import type { BindingAction, BindingLayout, ControllerNotation, Game, InputScheme } from '../types'

const LAYOUT_LABELS = {
  [BINDING_LAYOUT.leverless]: msg({ id: 'training.bindings.layout.leverless' }),
  [BINDING_LAYOUT.wasd]: msg({ id: 'training.bindings.layout.wasd' }),
  [BINDING_LAYOUT.stick]: msg({ id: 'training.bindings.layout.stick' }),
  [BINDING_LAYOUT.gamepad]: msg({ id: 'common.gamepad' }),
  [BINDING_LAYOUT.keyboard]: msg({ id: 'training.bindings.keyboard' }),
}

const LAYOUT_DESCRIPTIONS = {
  [BINDING_LAYOUT.leverless]: msg({ id: 'training.bindings.layoutLabel.leverless' }),
  [BINDING_LAYOUT.wasd]: msg({ id: 'training.bindings.layoutLabel.wasd' }),
  [BINDING_LAYOUT.stick]: msg({ id: 'training.bindings.layoutLabel.stick' }),
  [BINDING_LAYOUT.gamepad]: msg({ id: 'training.bindings.layoutLabel.gamepad' }),
  [BINDING_LAYOUT.keyboard]: msg({ id: 'training.bindings.layoutLabel.keyboard' }),
}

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
  keyboardBindings?: ReactNode
  headingId?: string
}

export function BindingSettings({ game, scheme, actions, bindings, layout, notation, onSchemeChange, onNotationChange, onLayoutChange, onBindingChange, keyboardBindings, headingId }: BindingSettingsProps) {
  const { i18n } = useLingui()
  const BindingLayoutComponent = BINDING_LAYOUT_COMPONENTS[layout]

  return (
    <fieldset className="binding-remap" aria-labelledby={headingId}>
      {headingId === undefined && <legend><Trans id="training.bindings.title" /></legend>}
      <div className="binding-remap-controls">
        {(game.inputSchemes?.length ?? 0) > 1 && <div className="game-setting-control">
          <span><Trans id="common.controlScheme" /></span>
          <ToggleGroup
            label={i18n.t('common.controlScheme')}
            options={(game.inputSchemes ?? []).map(({ id, icon, color, name }) => ({ id, label: <>{icon && <span className="control-scheme-icon" style={{ color }}>{icon}</span>}{name}</> }))}
            selected={scheme.id}
            onChange={onSchemeChange}
          />
        </div>}
        {layout !== BINDING_LAYOUT.keyboard && <div className="controller-notation-setting">
          <span><Trans id="training.bindings.gamepadLabels" /></span>
          <ToggleGroup label={i18n.t('training.bindings.gamepadLabels')} options={CONTROLLER_NOTATIONS.map((id) => ({ id, label: CONTROLLER_NOTATION_LABELS[id] }))} selected={notation} onChange={onNotationChange} />
        </div>}
      </div>
      <div className="binding-layout-setting">
        <span><Trans id="common.controller" /></span>
        <ToggleGroup
          label={i18n.t('training.bindings.layoutTitle')}
          options={BINDING_LAYOUTS.map((id) => ({ id, label: i18n.t(LAYOUT_LABELS[id]), disabled: id === BINDING_LAYOUT.keyboard && keyboardBindings === undefined }))}
          selected={layout}
          onChange={onLayoutChange}
        />
      </div>
      {layout === BINDING_LAYOUT.keyboard && keyboardBindings !== undefined ? keyboardBindings : <ControllerNotationContext.Provider value={notation}>
        <BindingStyleContext.Provider value={{ gameId: game.id, styleId: scheme.styleId ?? scheme.id }}>
          <div className={`binding-layout binding-layout-${layout}`} role="group" aria-label={i18n.t(LAYOUT_DESCRIPTIONS[layout])}>
            <BindingLayoutComponent actions={actions} bindings={bindings} onChange={onBindingChange} />
          </div>
        </BindingStyleContext.Provider>
      </ControllerNotationContext.Provider>}
    </fieldset>
  )
}
