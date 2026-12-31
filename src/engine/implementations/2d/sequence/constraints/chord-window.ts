import { getChordSpan } from '@/engine/observers/input-quality-parts'
import { SEQUENCE_CHECK } from '../checks'
import { toLimit } from '../limits'
import { getButtonInputs, measureButtons } from '../matched-inputs'
import type { MatchConstraint, StageMatch } from '../types'

const MIN_CHORD_SPREAD_FRAMES = 0

function measureChord({ matched }: StageMatch) {
  const span = getChordSpan(getButtonInputs(matched))
  if (!span) return undefined
  const { startTick, endTick } = span
  return { actual: endTick - startTick, inputs: { buttons: measureButtons(matched, [startTick, endTick]) }, span }
}

export const chordWindowConstraint: MatchConstraint = {
  id: SEQUENCE_CHECK.CHORD_WINDOW,
  appliesTo(command) {
    return command.stages.some((stage) => stage.buttons !== undefined)
  },
  measureLimits({ stages }, stageIndex, { config: { simultaneousButtonWindow: allowed } }) {
    const stage = stages[stageIndex]
    const chord = stage && measureChord(stage)
    return chord ? [toLimit({ check: SEQUENCE_CHECK.CHORD_WINDOW, tick: chord.span.endTick, allowed, ...chord }, MIN_CHORD_SPREAD_FRAMES)] : []
  },
  check({ stages }, { config: { simultaneousButtonWindow: allowed } }) {
    for (const stage of stages) {
      const chord = measureChord(stage)
      if (chord && chord.actual > allowed) return { ok: false, allowed, ...chord }
    }
    return { ok: true }
  },
}
