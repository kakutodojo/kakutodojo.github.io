import { BUTTON_EDGE, getButtonInput, getPresses, MATCHED_INPUT_KIND } from '@/engine'
import { toTickSpan } from '@/engine/observers/input-analysis'
import { SEQUENCE_CHECK } from '../checks'
import { BUTTON_TRIGGER_KIND, type ButtonEvent } from '../command'
import { getMatchedEntryTick } from '../matched-inputs'
import type { CompiledCommand, CompiledStage, MatchConstraint } from '../types'

function getReleasedButtons({ buttons = [] }: CompiledStage): string[] {
  const releases = buttons.filter(({ trigger }) => trigger.kind === BUTTON_TRIGGER_KIND.RELEASE)
  return [...new Set(releases.flatMap(({ groups }) => groups.flat()))]
}

function staysHeld({ trigger }: ButtonEvent): boolean {
  return trigger.kind !== BUTTON_TRIGGER_KIND.HOLD || !trigger.release
}

type HeldButton = {
  button: string
  pressStage: number
  releaseStage: number
}

function findHeldButtons({ stages }: CompiledCommand, currentStage: number): HeldButton[] {
  return stages.slice(currentStage).flatMap((releaseStage) => (
    getReleasedButtons(releaseStage).flatMap((button) => {
      const lastUse = stages.slice(0, releaseStage.index)
        .flatMap(({ index, buttons = [] }) => buttons.map((event) => ({ event, pressStage: index })))
        .filter(({ event }) => event.groups.flat().includes(button))
        .at(-1)
      return lastUse && lastUse.pressStage < currentStage && staysHeld(lastUse.event) ? [{ button, pressStage: lastUse.pressStage, releaseStage: releaseStage.index }] : []
    })
  ))
}

export const heldButtonsConstraint: MatchConstraint = {
  id: SEQUENCE_CHECK.HELD_BUTTONS,
  appliesTo(command) {
    return command.stages.slice(1).some((stage) => getReleasedButtons(stage).length > 0)
  },
  check({ command, currentStage, stages, endTick }, { player }) {
    for (const { button, pressStage, releaseStage } of findHeldButtons(command, currentStage)) {
      const presses = getPresses(stages[pressStage]?.matched ?? [])
      const press = presses.find((entry) => entry.button === button)
      if (!press) {
        // A release can match through an alias.
        const release = releaseStage === currentStage && presses.length > 0 ? stages[currentStage]?.matched.find((entry) => (
          entry.kind === MATCHED_INPUT_KIND.BUTTON && entry.trigger === BUTTON_EDGE.RELEASE && entry.button === button
        )) : undefined
        if (release) return { ok: false, actual: 0, allowed: endTick - (stages[pressStage]?.endTick ?? endTick), span: toTickSpan(getMatchedEntryTick(release)) }
        continue
      }
      const inputs = stages[currentStage]?.matched.flatMap((entry) => getButtonInput(entry) ?? []) ?? []
      const releaseTick = inputs.find((input) => input.button === button)?.tick ?? endTick + 1
      const droppedTick = player.inputHistory.find(({ tick, held }) => tick > press.tick && !held.includes(button))?.tick
      if (droppedTick !== undefined && droppedTick < releaseTick) {
        return { ok: false, actual: droppedTick - press.tick, allowed: releaseTick - press.tick, span: toTickSpan(droppedTick) }
      }
    }
    return { ok: true }
  },
  getVariant({ command, currentStage, stages }) {
    return findHeldButtons(command, currentStage + 1)
      .filter(({ button, pressStage }) => getPresses(stages[pressStage]?.matched ?? []).some((press) => press.button === button))
      .map(({ button }) => button)
      .join()
  },
}
