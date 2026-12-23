import { BUTTON_EDGE, getPresses, includesPress, MATCHED_INPUT_KIND, type MatchedInput } from '@/engine'
import { BUTTON_TRIGGER_KIND, type ButtonTriggerMap } from '../command'
import type { ButtonEventMatcher, SampleWindow, StageMatch } from '../types'
import { LENIENCY } from '../leniency'
import { isPressEdge } from '../samples'
import { createChordMatches, createEdgeMatching } from './common'
import { getCancelledMove } from '../features/cancelled-move'

function releasesUnmatchedPress(match: StageMatch, window: SampleWindow, previousMatched: readonly MatchedInput[]): boolean {
  const previousPresses = getPresses(previousMatched)
  if (previousPresses.length === 0) return true
  return match.matched.every((entry) => {
    if (entry.kind !== MATCHED_INPUT_KIND.BUTTON) return true
    const press = window.allSamples
      .filter((sample) => sample.tick < entry.tick && isPressEdge(window.allSamples, sample, entry.button))
      .at(-1)
    return !press || !includesPress(previousPresses, { button: entry.button, tick: press.tick })
  })
}

export const pressButtonMatcher: ButtonEventMatcher<ButtonTriggerMap[typeof BUTTON_TRIGGER_KIND.PRESS]> = {
  kind: BUTTON_TRIGGER_KIND.PRESS,
  validate: () => ({ kind: BUTTON_TRIGGER_KIND.PRESS }),
  ...createEdgeMatching([BUTTON_EDGE.PRESS], { before: false, after: true }),
  match(event, window, context) {
    const presses = createChordMatches(event, window, context, [BUTTON_EDGE.PRESS])
    const allowsNegativeEdge = context.config.negativeEdgeOnPress && context.command.stages[context.stageIndex]?.directions !== undefined
      && !getCancelledMove(context.command, context.stageIndex)
    if (!allowsNegativeEdge) return { matches: presses }
    const negativeEdges = createChordMatches(event, window, context, [BUTTON_EDGE.RELEASE], [LENIENCY.NEGATIVE_EDGE])
      .filter((match) => releasesUnmatchedPress(match, window, context.previousMatched))
      .map((match) => ({ ...match, optional: true }))
    return { matches: [...presses, ...negativeEdges] }
  },
}
