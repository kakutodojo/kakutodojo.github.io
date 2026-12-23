import { BUTTON_EDGE } from '@/engine'
import { BUTTON_TRIGGER_KIND, type ButtonTriggerMap } from '../command'
import type { ButtonEventMatcher } from '../types'
import { createEdgeMatching } from './common'

export const pressOrReleaseButtonMatcher: ButtonEventMatcher<ButtonTriggerMap[typeof BUTTON_TRIGGER_KIND.PRESS_OR_RELEASE]> = {
  kind: BUTTON_TRIGGER_KIND.PRESS_OR_RELEASE,
  validate: () => ({ kind: BUTTON_TRIGGER_KIND.PRESS_OR_RELEASE }),
  ...createEdgeMatching([BUTTON_EDGE.PRESS, BUTTON_EDGE.RELEASE], { before: false, after: false }),
}
