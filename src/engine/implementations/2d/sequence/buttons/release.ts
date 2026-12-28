import { BUTTON_TRIGGER_EDGES, BUTTON_TRIGGER_KIND, type ButtonTriggerMap } from '../command'
import type { ButtonEventMatcher } from '../types'
import { createEdgeMatching } from './common'

export const releaseButtonMatcher: ButtonEventMatcher<ButtonTriggerMap[typeof BUTTON_TRIGGER_KIND.RELEASE]> = {
  kind: BUTTON_TRIGGER_KIND.RELEASE,
  validate: () => ({ kind: BUTTON_TRIGGER_KIND.RELEASE }),
  ...createEdgeMatching(BUTTON_TRIGGER_EDGES[BUTTON_TRIGGER_KIND.RELEASE], { before: true, after: false }),
}
