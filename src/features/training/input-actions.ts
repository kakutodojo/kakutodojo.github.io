import { SPECIAL_INPUT_ACTIONS } from './constants'
import { getEddienputActionNotation } from '../../lib/eddieinput-config-generation.js'
import type { InputScheme } from './types'

export function getAvailableInputActions(scheme: InputScheme) {
  return [...new Set([...scheme.actions, ...SPECIAL_INPUT_ACTIONS, ...(scheme.specialActions ?? [])])]
}

export function getAvailableEddieinputActions(scheme: InputScheme) {
  const physicalActions = scheme.actions.map((id) => {
    const notation = getEddienputActionNotation(scheme, id)
    return notation === id ? id : { id, notation }
  })
  return [...physicalActions, ...new Set([...SPECIAL_INPUT_ACTIONS, ...(scheme.specialActions ?? [])])]
}
