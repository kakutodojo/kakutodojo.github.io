import { toTickSpan } from '@/engine/observers/input-analysis'
import { SEQUENCE_CHECK } from '../checks'
import { MIN_STAGE_GAP_FRAMES } from '../command'
import type { MatchConstraint } from '../types'

export const stageGapsConstraint: MatchConstraint = {
  id: SEQUENCE_CHECK.STAGE_GAPS,
  appliesTo(command) {
    return command.stages.some((stage) => stage.minGapFromPrevious !== undefined || stage.maxGapFromPrevious !== undefined)
  },
  check(candidate) {
    for (const [stageIndex, { endTick, inputTick = endTick, gapFromPrevious = 0 }] of candidate.stages.entries()) {
      const { minGapFromPrevious = MIN_STAGE_GAP_FRAMES, maxGapFromPrevious } = candidate.command.stages[stageIndex] ?? {}
      if (gapFromPrevious < minGapFromPrevious) return { ok: false, framesEarly: minGapFromPrevious - gapFromPrevious }
      if (maxGapFromPrevious !== undefined && gapFromPrevious > maxGapFromPrevious) {
        return { ok: false, actual: gapFromPrevious, allowed: maxGapFromPrevious, span: toTickSpan(inputTick) }
      }
    }
    return { ok: true }
  },
  opensAt(command, stage, originTick) {
    const minGap = command.stages[stage]?.minGapFromPrevious
    return minGap === undefined ? undefined : originTick + minGap
  },
}
