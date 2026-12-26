import { msg } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react'
import { useEffect } from 'react'
import { INPUT_EDGE_KIND } from '@/engine'
import { CollapsiblePanel } from '@/features/training/components/collapsible-panel'
import type { ControllerNotation } from '@/features/training/types'
import { CONTROLLER_DEVICE, getBindingLabel, START_CONTROL, type ControllerBindings, type ControllerDevice } from '../bindings'
import { getInputLabel, type ControllerControl } from '../controls'
import type { SessionControllers } from '../use-session-controllers'

const CAPTURE_PROMPTS = {
  [CONTROLLER_DEVICE.KEYBOARD]: msg({ id: 'controller.binding.pressKey' }),
  [CONTROLLER_DEVICE.GAMEPAD]: msg({ id: 'controller.binding.pressButton' }),
}

const CAPTURING_CLASS_NAME = 'is-capturing'

type BindingPanelProps = {
  controllers: SessionControllers
  controls: readonly ControllerControl[]
  bindings: ControllerBindings
}

type BindingListProps = BindingPanelProps & { device: ControllerDevice; notation?: ControllerNotation; disabled?: boolean }

function BindingRows({ device, controllers: { capture, beginCapture, cancelCapture }, controls, bindings, notation, disabled }: BindingListProps) {
  const { i18n } = useLingui()
  return <div className="binding-rows">
    {controls.map(({ id, label = getInputLabel(id, i18n) }) => {
      const isCapturing = capture?.device === device && capture.control === id
      const value = getBindingLabel(bindings, device, id, i18n, notation)
      const bindingLabel = value === undefined ? <span className="binding-unassigned"><Trans id="controller.binding.unassigned" /></span> : <kbd>{value}</kbd>
      return <button key={id} type="button" disabled={disabled} className={isCapturing ? CAPTURING_CLASS_NAME : undefined}
        onBlur={() => { if (isCapturing) cancelCapture() }}
        onClick={({ currentTarget }) => {
          currentTarget.focus()
          beginCapture({ device, control: id })
        }}>
        <span>{label}</span>
        {isCapturing ? <strong>{i18n.t(CAPTURE_PROMPTS[device])}</strong> : bindingLabel}
      </button>
    })}
  </div>
}

function BindingList({ label, ...props }: BindingListProps & { label: string }) {
  const { i18n } = useLingui()
  const groups = [
    { key: 'directions', title: i18n.t('controller.binding.generalAndDirections'), controls: props.controls.filter(({ id, inputs }) => id === START_CONTROL.id || inputs[0]?.inputKind === INPUT_EDGE_KIND.CONTROL) },
    { key: 'attacks', title: i18n.t('controller.binding.attackButtons'), controls: props.controls.filter(({ inputs }) => inputs.length === 1 && inputs[0]?.inputKind === INPUT_EDGE_KIND.BUTTON) },
  ]
  const macros = props.controls.filter(({ inputs }) => inputs.length > 1)

  return <div className="binding-list" role="group" aria-label={label}>
    {groups.filter(({ controls }) => controls.length > 0).map(({ key, title, controls }) => <div className="binding-group" key={key}>
      <h3>{title}</h3>
      <BindingRows {...props} controls={controls} />
    </div>)}
    {macros.length > 0 && <CollapsiblePanel className="binding-macros" summary={i18n.t('controller.binding.macros', { count: macros.length })} defaultOpen={false}>
      <BindingRows {...props} controls={macros} />
    </CollapsiblePanel>}
  </div>
}

export function KeyboardBindings(props: BindingPanelProps) {
  const { i18n } = useLingui()
  return <div className="binding-panel">
    <p><Trans id="controller.binding.keyboardHelp" /></p>
    <BindingList {...props} controls={[START_CONTROL, ...props.controls]} label={i18n.t('controller.binding.keyboardTitle')} device={CONTROLLER_DEVICE.KEYBOARD} />
  </div>
}

export function GamepadPanel(props: BindingPanelProps & { notation: ControllerNotation }) {
  const { capture, cancelCapture, gamepads, gamepadIndex, isClaimingGamepad, assignGamepad, claimGamepad, cancelClaim } = props.controllers
  const { i18n } = useLingui()
  useEffect(() => cancelClaim, [cancelClaim])

  return <div className="binding-panel">
    {gamepads.length === 0 && <p><Trans id="controller.binding.connectGamepad" /></p>}
    <div className="controller-assignment">
      <label>
        <Trans id="controller.binding.assignedGamepad" />
        <select value={gamepadIndex ?? ''} onChange={(event) => assignGamepad(event.target.value === '' ? undefined : Number(event.target.value))}>
          <option value="">{i18n.t('controller.binding.noGamepad')}</option>
          {gamepads.map(({ index, name }) => <option key={index} value={index}>{i18n.t('controller.binding.gamepadOption', { name: name || i18n.t('common.gamepad'), index })}</option>)}
        </select>
      </label>
      <button type="button" className={isClaimingGamepad ? CAPTURING_CLASS_NAME : undefined} aria-pressed={isClaimingGamepad} disabled={gamepads.length === 0} onClick={isClaimingGamepad ? cancelClaim : claimGamepad}>
        {isClaimingGamepad ? i18n.t(CAPTURE_PROMPTS[CONTROLLER_DEVICE.GAMEPAD]) : i18n.t('controller.binding.assignGamepad')}
      </button>
      <p aria-live="polite">{isClaimingGamepad ? i18n.t('controller.binding.assignGamepadHelp') : ''}</p>
    </div>
    <CollapsiblePanel className="gamepad-capture" summary={i18n.t('controller.binding.bindGamepadButton')} defaultOpen={false}
      onOpenChange={(open) => { if (!open && capture?.device === CONTROLLER_DEVICE.GAMEPAD) cancelCapture() }}>
      <p><Trans id="controller.binding.gamepadHelp" /></p>
      <BindingList {...props} label={i18n.t('controller.binding.gamepadTitle')} device={CONTROLLER_DEVICE.GAMEPAD} disabled={gamepadIndex === undefined} />
    </CollapsiblePanel>
  </div>
}
