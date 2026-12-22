import { getButtonInput } from '@/engine'
import { SEQUENCE_CHECK } from '../checks'
import type { MatchConstraint } from '../types'

export const chordWindowConstraint: MatchConstraint = {
  id: SEQUENCE_CHECK.CHORD_WINDOW,
  appliesTo(command) {
    return command.stages.some((stage) => stage.buttons !== undefined)
  },
  check(candidate, context) {
    for (const stage of candidate.stages) {
      const ticks = stage.matched.flatMap((entry) => getButtonInput(entry)?.tick ?? [])
      if (ticks.length <= 1) continue
      const spread = Math.max(...ticks) - Math.min(...ticks)
      if (spread > context.config.simultaneousButtonWindow) {
        return { ok: false, actual: spread, allowed: context.config.simultaneousButtonWindow }
      }
    }
    return { ok: true }
  },
}
