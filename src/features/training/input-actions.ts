import { SPECIAL_INPUT_ACTIONS } from './constants'
import type { InputScheme } from './types'

const DEFAULT_CONTROLLER_ACTION_ROW_SIZE = 4

export function getAvailableInputActions(scheme: InputScheme) {
  return [...new Set([...scheme.actions, ...SPECIAL_INPUT_ACTIONS, ...(scheme.specialActions ?? [])])]
}

export function getControllerActionRows(actions: string[], actionRows?: string[][]) {
  if (actionRows) return actionRows
  return actions.reduce<string[][]>((rows, action, index) => {
    if (index % DEFAULT_CONTROLLER_ACTION_ROW_SIZE === 0) rows.push([])
    rows.at(-1)?.push(action)
    return rows
  }, [])
}
