import { useEffect } from 'react'
import { INPUT_EDGE_KIND } from '@/engine'
import { CollapsiblePanel } from '@/features/training/components/collapsible-panel'
import type { ControllerNotation } from '@/features/training/types'
import { CONTROLLER_DEVICE, getBindingLabel, START_CONTROL, UNASSIGNED_LABEL, type ControllerBindings, type ControllerDevice } from '../bindings'
import type { ControllerControl } from '../controls'
import type { SessionControllers } from '../use-session-controllers'

const CAPTURE_LABELS: Readonly<Record<ControllerDevice, string>> = {
  [CONTROLLER_DEVICE.KEYBOARD]: 'Press a key…',
  [CONTROLLER_DEVICE.GAMEPAD]: 'Press a button…',
}
const CAPTURING_CLASS_NAME = 'is-capturing'

type BindingPanelProps = {
  controllers: SessionControllers
  controls: readonly ControllerControl[]
  bindings: ControllerBindings
}

type BindingListProps = BindingPanelProps & { device: ControllerDevice; notation?: ControllerNotation; disabled?: boolean }

function BindingRows({ device, controllers: { capture, beginCapture, cancelCapture }, controls, bindings, notation, disabled }: BindingListProps) {
  return <div className="binding-rows">
    {controls.map(({ id, label }) => {
      const isCapturing = capture?.device === device && capture.control === id
      const value = getBindingLabel(bindings, device, id, notation)
      const bindingLabel = value === UNASSIGNED_LABEL ? <span className="binding-unassigned">{value}</span> : <kbd>{value}</kbd>
      return <button key={id} type="button" disabled={disabled} className={isCapturing ? CAPTURING_CLASS_NAME : undefined}
        onBlur={() => { if (isCapturing) cancelCapture() }}
        onClick={({ currentTarget }) => {
          currentTarget.focus()
          beginCapture({ device, control: id })
        }}>
        <span>{label}</span>
        {isCapturing ? <strong>{CAPTURE_LABELS[device]}</strong> : bindingLabel}
      </button>
    })}
  </div>
}

function BindingList({ label, ...props }: BindingListProps & { label: string }) {
  const groups = [
    { title: 'General and directions', controls: props.controls.filter(({ id, inputs }) => id === START_CONTROL.id || inputs[0]?.inputKind === INPUT_EDGE_KIND.CONTROL) },
    { title: 'Attack buttons', controls: props.controls.filter(({ inputs }) => inputs.length === 1 && inputs[0]?.inputKind === INPUT_EDGE_KIND.BUTTON) },
  ]
  const macros = props.controls.filter(({ inputs }) => inputs.length > 1)

  return <div className="binding-list" role="group" aria-label={label}>
    {groups.filter(({ controls }) => controls.length > 0).map(({ title, controls }) => <div className="binding-group" key={title}>
      <h3>{title}</h3>
      <BindingRows {...props} controls={controls} />
    </div>)}
    {macros.length > 0 && <CollapsiblePanel className="binding-macros" summary={`Macros (${macros.length})`} defaultOpen={false}>
      <BindingRows {...props} controls={macros} />
    </CollapsiblePanel>}
  </div>
}

export function KeyboardBindings(props: BindingPanelProps) {
  return <div className="binding-panel">
    <p>Select a row, then press its new key. Esc cancels. Tab, Ctrl, Alt, and Command stay with the browser.</p>
    <BindingList {...props} controls={[START_CONTROL, ...props.controls]} label="Keyboard bindings" device={CONTROLLER_DEVICE.KEYBOARD} />
  </div>
}

export function GamepadPanel(props: BindingPanelProps & { notation: ControllerNotation }) {
  const { capture, cancelCapture, gamepads, gamepadIndex, isClaimingGamepad, assignGamepad, claimGamepad, cancelClaim } = props.controllers
  useEffect(() => cancelClaim, [cancelClaim])

  return <div className="binding-panel">
    {gamepads.length === 0 && <p>Connect a controller and press any button on it.</p>}
    <div className="controller-assignment">
      <label>
        Assigned gamepad
        <select value={gamepadIndex ?? ''} onChange={(event) => assignGamepad(event.target.value === '' ? undefined : Number(event.target.value))}>
          <option value="">None</option>
          {gamepads.map(({ index, label }) => <option key={index} value={index}>{label}</option>)}
        </select>
      </label>
      <button type="button" className={isClaimingGamepad ? CAPTURING_CLASS_NAME : undefined} aria-pressed={isClaimingGamepad} disabled={gamepads.length === 0} onClick={isClaimingGamepad ? cancelClaim : claimGamepad}>
        {isClaimingGamepad ? CAPTURE_LABELS[CONTROLLER_DEVICE.GAMEPAD] : 'Assign by button press'}
      </button>
      <p aria-live="polite">{isClaimingGamepad ? 'Press any button on the gamepad to assign it. Esc cancels.' : ''}</p>
    </div>
    <CollapsiblePanel className="gamepad-capture" summary="Bind by pressing a button" defaultOpen={false}
      onOpenChange={(open) => { if (!open && capture?.device === CONTROLLER_DEVICE.GAMEPAD) cancelCapture() }}>
      <p>Select a move, then press its new button. Esc cancels.</p>
      <BindingList {...props} label="Gamepad bindings" device={CONTROLLER_DEVICE.GAMEPAD} disabled={gamepadIndex === undefined} />
    </CollapsiblePanel>
  </div>
}
