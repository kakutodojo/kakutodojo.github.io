import { BUTTON_EDGE, type CommandDescription } from '@/engine'
import type { SignFacing } from '@/engine/implementations/2d/directions'
import type { InputRuns } from '@/features/controller/input-recorder'
import { getNumpadDirection } from '@/features/controller/direction-notation'
import { INPUT_GRAPH_ITEM_KIND, type InputGraphItem } from '@/features/training/input-graph'
import { MOTION_MARKER, type MotionGroup, type MotionToken } from '@/features/training/input-motion-groups'
import { INPUT_REF_KIND } from '@/lib/eddieinput-types'
import { NEUTRAL_NUMPAD_DIRECTION } from '@/engine/implementations/2d/directions'

type AttemptInputsOptions = {
  runs: InputRuns
  facing: SignFacing
  goal: CommandDescription
  ignoredTicks: readonly number[]
  ignoredLabel: string
}

function usesReleases({ stages }: CommandDescription): boolean {
  return stages.some(({ buttons = [] }) => buttons.some(({ trigger }) => trigger !== BUTTON_EDGE.PRESS))
}

export function getAttemptInputs({ runs, facing, goal, ignoredTicks, ignoredLabel }: AttemptInputsOptions): { groups: MotionGroup[]; items: InputGraphItem[] } {
  const showsReleases = usesReleases(goal)
  const groups: MotionGroup[] = []
  const items: InputGraphItem[] = []
  let openGroup: MotionToken[] = []
  let direction: string = NEUTRAL_NUMPAD_DIRECTION
  let held: readonly string[] = []

  const closeGroup = () => {
    if (openGroup.length > 0) groups.push({ tokens: openGroup })
    openGroup = []
  }

  for (const run of runs) {
    const nextDirection = getNumpadDirection(run.direction, facing)
    const pressed = run.held.filter((button) => !held.includes(button))
    const released = showsReleases ? held.filter((button) => !run.held.includes(button)) : []
    const buttons: MotionToken[] = [
      ...pressed.map((id) => ({ kind: INPUT_REF_KIND.action, id, marker: showsReleases ? MOTION_MARKER.hold : undefined })),
      ...released.map((id) => ({ kind: INPUT_REF_KIND.action, id, marker: MOTION_MARKER.release })),
    ]
    const isNewDirection = nextDirection !== direction && nextDirection !== NEUTRAL_NUMPAD_DIRECTION
    const tokens: MotionToken[] = [...(isNewDirection ? [{ kind: INPUT_REF_KIND.direction, id: nextDirection }] : []), ...buttons]
    direction = nextDirection
    held = run.held

    const previous = items.at(-1)
    if (tokens.length === 0 && previous?.kind === INPUT_GRAPH_ITEM_KIND.wait) {
      previous.frames += run.frames
      continue
    }
    if (tokens.length > 0) items.push({ kind: INPUT_GRAPH_ITEM_KIND.node, group: { tokens } })
    if (tokens.length > 0 && ignoredTicks.includes(run.startTick)) items.push({ kind: INPUT_GRAPH_ITEM_KIND.marker, label: ignoredLabel })
    items.push({ kind: INPUT_GRAPH_ITEM_KIND.wait, frames: run.frames })
    openGroup.push(...tokens)
    if (buttons.length > 0) closeGroup()
  }
  closeGroup()
  return { groups, items: groups.length > 0 ? items : [] }
}
