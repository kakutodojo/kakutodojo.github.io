import { INPUT_CHANGE_KIND, parseInputChange, parseWait, SIMULTANEOUS_INPUT_SEPARATOR } from './eddieinput-grammar'
import { expandMacroSteps } from './eddieinput-macros'
import type { DirectionNotation, InputFrame, InputHistoryEntry } from './eddieinput-types'

export { getHeldInput, getReleasedInput, INPUT_CHANGE_KIND, SIMULTANEOUS_INPUT_SEPARATOR } from './eddieinput-grammar'
export type { DirectionInput, DirectionNotation, InputFrame, InputHistoryEntry } from './eddieinput-types'

export function mirrorDirection(direction: string, notation: DirectionNotation) {
  return notation.directions.find((item) => item.id === direction)?.mirror ?? direction
}

export type EddieinputAction = string | { id: string; notation: string }

function getCanonicalActionId(action: EddieinputAction) {
  if (typeof action !== 'string') return action.id
  return action
}

function getActionNotation(action: EddieinputAction) {
  if (typeof action !== 'string') return action.notation
  return action
}

function getActionsByNotation(availableActions: EddieinputAction[]) {
  const actionsByNotation = new Map<string, string>()
  const definitionsByNotation = new Map<string, EddieinputAction>()

  for (const action of availableActions) {
    const notation = getActionNotation(action)
    const existing = definitionsByNotation.get(notation)
    if (existing !== undefined) {
      throw new Error(`Duplicate Eddienput action notation “${notation}” for actions “${getCanonicalActionId(existing)}” and “${getCanonicalActionId(action)}”.`)
    }
    definitionsByNotation.set(notation, action)
    actionsByNotation.set(notation, getCanonicalActionId(action))
  }

  return actionsByNotation
}

function getDirectionsByNotation(notation: DirectionNotation) {
  const directionsByNotation = new Map<string, DirectionNotation['directions'][number]>()
  for (const direction of notation.directions) {
    if (directionsByNotation.has(direction.id)) {
      throw new Error(`Duplicate Eddienput direction notation “${direction.id}”.`)
    }
    directionsByNotation.set(direction.id, direction)
  }
  return directionsByNotation
}

export function parseEddieinput(source: string, availableActions: EddieinputAction[], macros: Record<string, string>, notation: DirectionNotation): InputFrame[] {
  const heldActions = new Set<string>()
  let heldDirection = notation.neutral
  const frames: InputFrame[] = []
  const actionsByNotation = getActionsByNotation(availableActions)
  const directionsByNotation = getDirectionsByNotation(notation)
  const steps = expandMacroSteps(source, macros)

  for (const step of steps) {
    const waitFrames = parseWait(step)
    if (waitFrames !== undefined) {
      for (let frame = 0; frame < waitFrames; frame += 1) {
        frames.push({ direction: heldDirection, actions: [...heldActions] })
      }
      continue
    }

    const changes = step.split(SIMULTANEOUS_INPUT_SEPARATOR).map((input) => parseInputChange(input))
    const tappedActions = new Set<string>()
    const actionStates = new Map<string, boolean>()
    let frameDirection = heldDirection

    for (const change of changes) {
      const direction = directionsByNotation.get(change.value)
      const action = actionsByNotation.get(change.value)

      if (!direction && !action) {
        throw new Error(`Unknown input “${change.value}”.`)
      }

      if (direction) {
        if (change.kind === INPUT_CHANGE_KIND.hold) {
          heldDirection = direction.id
          frameDirection = direction.id
        }
        if (change.kind === INPUT_CHANGE_KIND.release) {
          heldDirection = notation.neutral
          frameDirection = notation.neutral
        }
        if (change.kind === INPUT_CHANGE_KIND.tap) {
          frameDirection = direction.id
        }
        continue
      }

      if (change.kind === INPUT_CHANGE_KIND.hold) {
        heldActions.add(action!)
        actionStates.set(action!, true)
      }
      if (change.kind === INPUT_CHANGE_KIND.release) {
        heldActions.delete(action!)
        actionStates.set(action!, false)
      }
      if (change.kind === INPUT_CHANGE_KIND.tap) {
        tappedActions.add(action!)
        actionStates.set(action!, true)
      }
    }

    frames.push({
      direction: frameDirection,
      actions: [...new Set([...heldActions, ...tappedActions])].filter((action) => actionStates.get(action) !== false),
    })
  }

  return frames
}

export function groupInputHistory(frames: InputFrame[]): InputHistoryEntry[] {
  return frames.reduce<InputHistoryEntry[]>((history, frame) => {
    const previous = history.at(-1)
    const sameDirection = previous?.direction === frame.direction
    const sameActions = previous?.actions.join(SIMULTANEOUS_INPUT_SEPARATOR) === frame.actions.join(SIMULTANEOUS_INPUT_SEPARATOR)

    if (previous && sameDirection && sameActions) {
      previous.frames += 1
      return history
    }

    history.push({ ...frame, frames: 1 })
    return history
  }, [])
}
