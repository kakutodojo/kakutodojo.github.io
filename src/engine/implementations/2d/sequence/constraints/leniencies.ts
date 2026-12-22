import { getCommandConfig } from '../features/reader-overrides'
import { DISALLOWED_INPUT_COUNTS } from '../checks'
import { LENIENCY, type Leniency } from '../leniency'
import { getDirections } from '../matched-inputs'
import type { ConstraintResult, MatchConstraint, MatchContext, StageMatch } from '../types'

type RequestedLeniency = Exclude<Leniency, typeof LENIENCY.EARLY_BUTTON>

function hasMotion(stage: StageMatch): boolean {
  return getDirections(stage.matched).length > 1
}

const LENIENCY_ALLOWED: Readonly<Record<RequestedLeniency, (context: MatchContext, stage: StageMatch) => boolean>> = {
  [LENIENCY.SKIPPED_DIAGONAL]: ({ command, config }) => getCommandConfig(command, config).skippedDiagonals,
  [LENIENCY.NEGATIVE_EDGE]: ({ config }, stage) => config.negativeEdgeOnPress && hasMotion(stage),
}

function isRequestedLeniency(value: string): value is RequestedLeniency {
  return Object.hasOwn(LENIENCY_ALLOWED, value)
}

export const lenienciesConstraint: MatchConstraint = {
  id: 'leniencies',
  appliesTo() {
    return true
  },
  check(candidate, context): ConstraintResult {
    const leniencies: string[] = []
    for (const stage of candidate.stages) {
      for (const request of stage.leniencyRequests ?? []) {
        if (!isRequestedLeniency(request) || !LENIENCY_ALLOWED[request](context, stage)) return { ok: false, check: request, ...DISALLOWED_INPUT_COUNTS }
        leniencies.push(request)
      }
    }
    return { ok: true, leniencies }
  },
}
