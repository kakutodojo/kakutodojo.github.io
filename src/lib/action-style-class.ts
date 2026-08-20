import { normalizeActionStyleSuffix } from './action-style-normalization.js'

export const ACTION_STYLE_SURFACE = {
  action: 'action',
  bindingAction: 'binding-action',
} as const

export type ActionStyleSurface = (typeof ACTION_STYLE_SURFACE)[keyof typeof ACTION_STYLE_SURFACE]

const ACTION_CONTROLLER_STYLE_CLASS_PREFIX = 'action-controller'

export function getActionStyleClass(surface: ActionStyleSurface, gameId: string, styleId: string, actionId: string) {
  return `${surface}-${gameId}-${styleId}-${normalizeActionStyleSuffix(actionId)}`
}

export function getActionControllerStyleClass(gameId: string, styleId: string) {
  return `${ACTION_CONTROLLER_STYLE_CLASS_PREFIX}-${gameId}-${styleId}`
}
