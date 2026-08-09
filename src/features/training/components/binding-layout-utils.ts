import { CONTROLLER_BUTTONS, type ControllerButtonId } from '../constants'
import type { BindingAction, ControllerButton } from '../types'

export type BindingLayoutProps = {
  actions: BindingAction[]
  bindings: Record<string, string>
  onChange: (buttonId: string, action: string) => void
}

export const CONTROLLER_BUTTONS_BY_ID = Object.fromEntries(CONTROLLER_BUTTONS.map((button) => [button.id, button])) as Record<ControllerButtonId, ControllerButton>
