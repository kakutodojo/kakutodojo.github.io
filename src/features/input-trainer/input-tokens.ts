import type { CommandDescription } from '@/engine'
import { MOTION_MARKER, type MotionMarker, type MotionToken } from '@/features/training/input-motion-groups'
import type { InputScheme } from '@/features/training/types'
import { DIRECTION_PATTERN_KIND } from '@/engine/implementations/2d/sequence/command'
import { SIMULTANEOUS_INPUT_SEPARATOR } from '@/lib/eddieinput-grammar'
import { INPUT_REF_KIND } from '@/lib/eddieinput-types'
import { getMotionIcons, type MotionIcon } from '@/lib/motion-icons'
import { MOVE_INPUT_TRIGGER } from '@/lib/move-input'
import { BUTTON_CHOICE_SEPARATOR, getStageOptions, splitButtonChoices, type CommandNotation } from '@/lib/notation-format'

const TRIGGER_MARKERS: Readonly<Record<string, MotionMarker>> = {
  [MOVE_INPUT_TRIGGER.HOLD]: MOTION_MARKER.hold,
  [MOVE_INPUT_TRIGGER.RELEASE]: MOTION_MARKER.release,
}

export type InputOption = {
  directions?: string
  motions?: MotionIcon[]
  tokens: (MotionToken & { separatorBefore?: string })[]
}

type TokenNotation = Pick<CommandNotation, 'showsArrows' | 'drawsMotions' | 'formatDirections'>

export function joinTaps({ stages }: CommandDescription): CommandDescription {
  const isTap = (stage: CommandDescription['stages'][number] | undefined) => stage?.directions?.pattern === DIRECTION_PATTERN_KIND.TAP
  return {
    stages: stages.reduce<CommandDescription['stages']>((joined, stage) => {
      const previous = joined.at(-1)
      if (!previous?.directions || !stage.directions || previous.buttons || stage.buttons || !isTap(previous) || !isTap(stage)) return [...joined, stage]
      const [first = [], second = []] = [previous.directions.steps, stage.directions.steps]
      const isSameTap = first.length === 1 && second.length === 1 && String(first[0]?.accepts) === String(second[0]?.accepts)
      if (!isSameTap) return [...joined, stage]
      const steps = [...first, ...second]
      return [...joined.slice(0, -1), { ...stage, directions: { ...stage.directions, steps } }]
    }, []),
  }
}

export function getStageInputs({ stages }: CommandDescription, { buttonAliases }: Pick<InputScheme, 'buttonAliases'>, { showsArrows, drawsMotions, formatDirections }: TokenNotation): InputOption[][] {
  return stages.map((stage) => getStageOptions(stage, buttonAliases).map(({ directions, buttons }) => {
    const buttonTokens = buttons.flatMap(({ ids, trigger }, eventIndex) => ids.flatMap((input, idIndex) => (
      splitButtonChoices(input).flatMap((choice, choiceIndex) => {
        const chordSeparator = eventIndex > 0 || idIndex > 0 ? SIMULTANEOUS_INPUT_SEPARATOR : undefined
        const firstSeparator = choiceIndex > 0 ? BUTTON_CHOICE_SEPARATOR : chordSeparator
        return choice.map((id, buttonIndex) => ({
          kind: INPUT_REF_KIND.action,
          id,
          marker: TRIGGER_MARKERS[trigger],
          separatorBefore: buttonIndex > 0 ? SIMULTANEOUS_INPUT_SEPARATOR : firstSeparator,
        }))
      })
    )))
    const motions = drawsMotions ? getMotionIcons(directions) : undefined
    if (motions) return { motions, tokens: buttonTokens }
    if (!showsArrows) return { directions: formatDirections(directions), tokens: buttonTokens }
    const directionTokens = directions.map(({ id, isHeld }) => ({ kind: INPUT_REF_KIND.direction, id, marker: isHeld ? MOTION_MARKER.hold : undefined }))
    return { tokens: [...directionTokens, ...buttonTokens] }
  }))
}
