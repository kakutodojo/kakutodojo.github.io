import { MATCHED_INPUT_KIND } from '@/engine'
import { BUTTON_TRIGGER_KIND, INPUT_EDGE_FRAMES, MIN_HOLD_FRAMES, type ButtonTriggerMap } from '../command'
import { makeHoldEntry, makeHoldRule } from '../hold-rules'
import type { ButtonEventMatcher, StageMatch, StagePartial } from '../types'
import { assertBoundsOrder, readBoolean, readFrames, readOptionalFrames } from '../validation'
import { mergePartials } from '../partials'
import { findChordHoldRuns } from './common'

export const holdButtonMatcher: ButtonEventMatcher<ButtonTriggerMap[typeof BUTTON_TRIGGER_KIND.HOLD]> = {
  kind: BUTTON_TRIGGER_KIND.HOLD,
  validate(trigger, commandId) {
    const minFrames = readFrames(trigger, 'minFrames', MIN_HOLD_FRAMES, commandId, 'hold minFrames')
    const maxFrames = readOptionalFrames(trigger, 'maxFrames', MIN_HOLD_FRAMES, commandId, 'hold maxFrames')
    assertBoundsOrder(minFrames, maxFrames, commandId, 'hold')
    const release = readBoolean(trigger, 'release', commandId, 'hold release flag')
    if (maxFrames !== undefined && !release) throw new Error(`Command “${commandId}” has a maximum hold that needs a release.`)
    return { kind: BUTTON_TRIGGER_KIND.HOLD, minFrames, maxFrames, release }
  },
  requiredHistoryFrames(trigger) {
    return Math.max(trigger.minFrames, trigger.maxFrames ?? 0)
  },
  idealFrames({ minFrames, release }) {
    return release ? minFrames + INPUT_EDGE_FRAMES : minFrames
  },
  heldState({ release }) {
    return { before: false, after: !release }
  },
  match(event, window, context) {
    const { minFrames, maxFrames, release } = event.trigger
    const matches: StageMatch[] = []
    const partials: StagePartial[] = []

    for (const run of event.groups.flatMap((group) => findChordHoldRuns(group, window, context))) {
      const active = run.lastHeldTick === context.currentTick
      const startTick = Math.min(...run.presses.map((press) => press.startTick))
      const heldFrames = run.lastHeldTick - run.chordStartTick + 1
      const holdEntries = (endTick: number | undefined) => run.presses.map((press) => makeHoldEntry(
        context.stageIndex,
        MATCHED_INPUT_KIND.BUTTON,
        press.button,
        press.startTick,
        endTick,
        (endTick ?? context.currentTick) - press.startTick + 1,
      ))
      const pushMatch = (endTick: number, lastHeldTick: number) => {
        const entries = holdEntries(lastHeldTick)
        matches.push({ matched: entries, startTick, endTick, inputTick: run.chordStartTick, holdRules: entries.map((hold) => makeHoldRule(hold, minFrames, maxFrames)) })
      }

      if (maxFrames !== undefined && run.lastHeldTick - startTick + 1 > maxFrames) {
        pushMatch(startTick + maxFrames, run.lastHeldTick)
      } else if (!release && heldFrames >= minFrames) {
        const completionTick = Math.max(run.chordStartTick + minFrames - 1, context.fromTick)
        pushMatch(completionTick, completionTick)
      } else if (active) {
        partials.push({ matched: holdEntries(undefined), startTick })
      } else {
        pushMatch(run.lastHeldTick + 1, run.lastHeldTick)
      }
    }

    return { matches, partial: matches.length === 0 ? mergePartials(partials) : undefined }
  },
}
