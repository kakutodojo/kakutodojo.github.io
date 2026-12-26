import type { I18n, MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import { INPUT_EDGE_KIND, type InputEdge } from '@/engine'
import { getAvailable2DDirectionalControls } from '@/engine/implementations/2d/directional-controls'
import { DEFAULT_2D_DIRECTIONAL_INPUT } from '@/engine/implementations/2d/directions'
import { STICK_CONTROL } from '@/engine/implementations/controllers/stick'
import { SIMULTANEOUS_INPUT_SEPARATOR } from '@/lib/eddieinput'
import { getBindableActionId, getEddienputActionNotation } from '@/lib/eddieinput-config-generation.js'
import type { InputScheme } from '@/features/training/types'

export type BoundInput = Pick<InputEdge, 'input' | 'inputKind'>

export const START_CONTROL_ID = 'start'

export type ControllerControl = {
  id: string
  label?: string
  inputs: readonly BoundInput[]
}

const CONTROL_LABELS: Readonly<Record<string, MessageDescriptor | undefined>> = {
  [STICK_CONTROL.LEFT]: msg({ id: 'controller.control.left' }),
  [STICK_CONTROL.RIGHT]: msg({ id: 'controller.control.right' }),
  [STICK_CONTROL.UP]: msg({ id: 'controller.control.up' }),
  [STICK_CONTROL.DOWN]: msg({ id: 'controller.control.down' }),
  [START_CONTROL_ID]: msg({ id: 'controller.control.startDrill' }),
}

export function getInputLabel(input: string, i18n: I18n): string {
  const label = CONTROL_LABELS[input]
  return label ? i18n.t(label) : input
}

function expandAction(action: InputScheme['bindableActions'][number], scheme: InputScheme): string[] {
  const id = getBindableActionId(action)
  if (scheme.actions.includes(id)) return [id]
  const candidates = typeof action === 'string' ? [] : [
    action.labelActions ?? [],
    getEddienputActionNotation(scheme, id).split(SIMULTANEOUS_INPUT_SEPARATOR),
  ]
  return candidates.find((parts) => parts.length > 0 && parts.every((part) => scheme.actions.includes(part))) ?? []
}

export function getControllerControls(scheme: InputScheme): ControllerControl[] {
  const directions = getAvailable2DDirectionalControls(DEFAULT_2D_DIRECTIONAL_INPUT).map((control) => ({
    id: control,
    inputs: [{ input: control, inputKind: INPUT_EDGE_KIND.CONTROL }],
  }))
  const actions = scheme.bindableActions.flatMap((action) => {
    const inputs = expandAction(action, scheme).map((input) => ({ input, inputKind: INPUT_EDGE_KIND.BUTTON }))
    const label = typeof action === 'string' ? action : action.label
    return inputs.length > 0 ? [{ id: getBindableActionId(action), label, inputs }] : []
  })
  return [...directions, ...actions]
}
