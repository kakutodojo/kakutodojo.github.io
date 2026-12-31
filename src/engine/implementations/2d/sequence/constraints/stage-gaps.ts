import { toTickSpan } from '@/engine/observers/input-analysis'
import { SEQUENCE_CHECK } from '../checks'
import { MIN_STAGE_GAP_FRAMES } from '../command'
import { toLimit } from '../limits'
import { getIdealGap } from '../stage-metadata'
import type { MatchConstraint } from '../types'

export const stageGapsConstraint: MatchConstraint = {
  id: SEQUENCE_CHECK.STAGE_GAPS,
  appliesTo(command) {
    return command.stages.some((stage) => stage.minGapFromPrevious !== undefined || stage.maxGapFromPrevious !== undefined)
  },
  measureLimits({ command, stages }, stageIndex, context) {
    const stage = stages[stageIndex]
    const definition = command.stages[stageIndex]
    const { maxGapFromPrevious } = definition ?? {}
    if (!stage || !definition || maxGapFromPrevious === undefined) return []
    const { endTick, inputTick = endTick, gapFromPrevious = MIN_STAGE_GAP_FRAMES } = stage
    return [toLimit({ check: SEQUENCE_CHECK.STAGE_GAPS, tick: inputTick, actual: gapFromPrevious, allowed: maxGapFromPrevious }, getIdealGap(definition, command.stages[stageIndex - 1], context))]
  },
  check(candidate) {
    for (const [stageIndex, { endTick, inputTick = endTick, gapFromPrevious = MIN_STAGE_GAP_FRAMES }] of candidate.stages.entries()) {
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
