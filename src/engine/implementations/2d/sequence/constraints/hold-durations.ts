import { SEQUENCE_CHECK } from '../checks'
import type { MatchConstraint } from '../types'

export const holdDurationsConstraint: MatchConstraint = {
  id: SEQUENCE_CHECK.HOLD_DURATIONS,
  appliesTo() {
    return true
  },
  check(candidate) {
    for (const stage of candidate.stages) {
      for (const rule of stage.holdRules ?? []) {
        if (rule.minFrames !== undefined && rule.hold.heldFrames < rule.minFrames) {
          return { ok: false, actual: rule.hold.heldFrames, allowed: rule.minFrames, inputs: { heldInput: rule.input } }
        }
        if (rule.maxFrames !== undefined && rule.hold.heldFrames > rule.maxFrames) {
          return { ok: false, actual: rule.hold.heldFrames, allowed: rule.maxFrames, inputs: { heldInput: rule.input } }
        }
      }
    }
    return { ok: true }
  },
}
