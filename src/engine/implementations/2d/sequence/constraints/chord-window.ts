import { MIN_CHORD_BUTTONS } from '@/engine/observers/input-quality-parts'
import { SEQUENCE_CHECK } from '../checks'
import { getButtonInputs, measureButtons } from '../matched-inputs'
import type { MatchConstraint } from '../types'

export const chordWindowConstraint: MatchConstraint = {
  id: SEQUENCE_CHECK.CHORD_WINDOW,
  appliesTo(command) {
    return command.stages.some((stage) => stage.buttons !== undefined)
  },
  check(candidate, context) {
    for (const stage of candidate.stages) {
      const inputs = getButtonInputs(stage.matched)
      if (inputs.length < MIN_CHORD_BUTTONS) continue
      const ticks = inputs.map(({ tick }) => tick)
      const earliestTick = Math.min(...ticks)
      const latestTick = Math.max(...ticks)
      const spread = latestTick - earliestTick
      if (spread > context.config.simultaneousButtonWindow) {
        return {
          ok: false,
          actual: spread,
          allowed: context.config.simultaneousButtonWindow,
          inputs: { buttons: measureButtons(stage.matched, [earliestTick, latestTick]) },
          span: { startTick: earliestTick, endTick: latestTick },
        }
      }
    }
    return { ok: true }
  },
}
