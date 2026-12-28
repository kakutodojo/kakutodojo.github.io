import { BUTTON_TRIGGER_EDGES, BUTTON_TRIGGER_KIND, type ButtonTriggerMap } from '../command'
import type { ButtonEventMatcher } from '../types'
import { createEdgeMatching } from './common'

export const pressButtonMatcher: ButtonEventMatcher<ButtonTriggerMap[typeof BUTTON_TRIGGER_KIND.PRESS]> = {
  kind: BUTTON_TRIGGER_KIND.PRESS,
  validate: () => ({ kind: BUTTON_TRIGGER_KIND.PRESS }),
  ...createEdgeMatching(BUTTON_TRIGGER_EDGES[BUTTON_TRIGGER_KIND.PRESS], { before: false, after: true }),
}
