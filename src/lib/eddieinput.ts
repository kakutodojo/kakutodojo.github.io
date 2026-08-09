import { INPUT_CHANGE_KIND, parseInputChange, parseWait, SIMULTANEOUS_INPUT_SEPARATOR } from './eddieinput-grammar'
import { expandMacroSteps } from './eddieinput-macros'
import type { DirectionNotation, InputFrame, InputHistoryEntry } from './eddieinput-types'

export { getHeldInput, getReleasedInput, INPUT_CHANGE_KIND, SIMULTANEOUS_INPUT_SEPARATOR } from './eddieinput-grammar'
export type { DirectionInput, DirectionNotation, InputFrame, InputHistoryEntry } from './eddieinput-types'

export function mirrorDirection(direction: string, notation: DirectionNotation) {
  return notation.directions.find((item) => item.id === direction)?.mirror ?? direction
}

export function parseEddieinput(source: string, availableActions: string[], macros: Record<string, string>, notation: DirectionNotation): InputFrame[] {
  const heldActions = new Set<string>()
  let heldDirection = notation.neutral
  const frames: InputFrame[] = []
  const allowedActions = new Set(availableActions.map((action) => action.toUpperCase()))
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
      const input = change.value.toUpperCase()
      const direction = notation.directions.find((item) => item.id.toUpperCase() === input)

      if (!direction && !allowedActions.has(input)) {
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
        heldActions.add(input)
        actionStates.set(input, true)
      }
      if (change.kind === INPUT_CHANGE_KIND.release) {
        heldActions.delete(input)
        actionStates.set(input, false)
      }
      if (change.kind === INPUT_CHANGE_KIND.tap) {
        tappedActions.add(input)
        actionStates.set(input, true)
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
