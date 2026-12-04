import { SPECIAL_INPUT_ACTIONS } from './constants'
import { createEddieinputParser } from '../../lib/eddieinput'
import { getEddienputActionNotation } from '../../lib/eddieinput-config-generation.js'
import type { InputScheme } from './types'

const PARSE_ERROR_FALLBACK = 'The input could not be parsed.'
const nonPhysicalActionsCache = new WeakMap<InputScheme, ReadonlySet<string>>()

export function getNonPhysicalActions(scheme: InputScheme): ReadonlySet<string> {
  let actions = nonPhysicalActionsCache.get(scheme)
  if (!actions) {
    actions = new Set([...SPECIAL_INPUT_ACTIONS, ...(scheme.specialActions ?? [])])
    nonPhysicalActionsCache.set(scheme, actions)
  }
  return actions
}

export function getAvailableInputActions(scheme: InputScheme) {
  return [...new Set([...scheme.actions, ...getNonPhysicalActions(scheme)])]
}

export function getAvailableEddieinputActions(scheme: InputScheme) {
  const physicalActions = scheme.actions.map((id) => {
    const notation = getEddienputActionNotation(scheme, id)
    return notation === id ? id : { id, notation }
  })
  return [...physicalActions, ...getNonPhysicalActions(scheme)]
}

export function createSchemeEddieinputParser(scheme: InputScheme, macros: Record<string, string>) {
  return createEddieinputParser(getAvailableEddieinputActions(scheme), macros, scheme.directionNotation)
}

export function parseSchemeEddieinput(source: string, scheme: InputScheme, macros: Record<string, string>) {
  return createSchemeEddieinputParser(scheme, macros).parse(source).frames
}

export function getParseErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : PARSE_ERROR_FALLBACK
}
