import { INPUT_CHANGE_KIND, parseInputChange, parseWait, SIMULTANEOUS_INPUT_SEPARATOR } from './eddieinput-grammar'
import { expandMacroStepEntries } from './eddieinput-macros'
import { EDDIEINPUT_STEP_KIND, INPUT_REF_KIND, type DirectionNotation, type EddieinputParseResult, type EddieinputStep, type InputFrame, type InputHistoryEntry, type InputRef } from './eddieinput-types'

export { getHeldInput, getReleasedInput, INPUT_CHANGE_KIND, SIMULTANEOUS_INPUT_SEPARATOR } from './eddieinput-grammar'
export type {
  DirectionInput,
  DirectionNotation,
  EddieinputInputStep,
  EddieinputParseResult,
  EddieinputStep,
  EddieinputWaitStep,
  InputFrame,
  InputHistoryEntry,
  InputRef,
  InputRefKind,
} from './eddieinput-types'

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

export type EddieinputParser = {
  parse: (source: string) => EddieinputParseResult
}

export function createEddieinputParser(availableActions: EddieinputAction[], macros: Record<string, string>, notation: DirectionNotation): EddieinputParser {
  const actionsByNotation = getActionsByNotation(availableActions)
  const directionsByNotation = getDirectionsByNotation(notation)
  const heldActions = new Set<string>()
  let heldDirection = notation.neutral

  const parse = (source: string): EddieinputParseResult => {
    const frames: InputFrame[] = []
    const steps: EddieinputStep[] = []

    for (const { step, token, neutral } of expandMacroStepEntries(source, macros, notation.neutral)) {
      const waitFrames = parseWait(step)
      if (waitFrames !== undefined) {
        steps.push({ kind: EDDIEINPUT_STEP_KIND.wait, start: frames.length, frames: waitFrames })
        for (let frame = 0; frame < waitFrames; frame += 1) {
          frames.push({ direction: heldDirection, actions: [...heldActions] })
        }
        continue
      }

      const changes = step.split(SIMULTANEOUS_INPUT_SEPARATOR).map((input) => parseInputChange(input))
      const holds: InputRef[] = []
      const releases: InputRef[] = []
      const taps: InputRef[] = []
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
          const ref: InputRef = { kind: INPUT_REF_KIND.direction, id: direction.id }
          if (direction.id === notation.neutral) {
            heldDirection = notation.neutral
            frameDirection = notation.neutral
            taps.push(ref)
            continue
          }
          if (change.kind === INPUT_CHANGE_KIND.hold) {
            heldDirection = direction.id
            frameDirection = direction.id
            holds.push(ref)
          }
          if (change.kind === INPUT_CHANGE_KIND.release) {
            heldDirection = notation.neutral
            frameDirection = notation.neutral
            releases.push(ref)
          }
          if (change.kind === INPUT_CHANGE_KIND.tap) {
            frameDirection = direction.id
            taps.push(ref)
          }
          continue
        }

        const ref: InputRef = { kind: INPUT_REF_KIND.action, id: action! }
        if (change.kind === INPUT_CHANGE_KIND.hold) {
          heldActions.add(action!)
          actionStates.set(action!, true)
          holds.push(ref)
        }
        if (change.kind === INPUT_CHANGE_KIND.release) {
          heldActions.delete(action!)
          actionStates.set(action!, false)
          releases.push(ref)
        }
        if (change.kind === INPUT_CHANGE_KIND.tap) {
          tappedActions.add(action!)
          actionStates.set(action!, true)
          taps.push(ref)
        }
      }

      steps.push({ kind: EDDIEINPUT_STEP_KIND.input, start: frames.length, token, neutral, holds, releases, taps })
      frames.push({
        direction: frameDirection,
        actions: [...new Set([...heldActions, ...tappedActions])].filter((action) => actionStates.get(action) !== false),
      })
    }

    return { frames, steps }
  }

  return { parse }
}

export function parseEddieinput(source: string, availableActions: EddieinputAction[], macros: Record<string, string>, notation: DirectionNotation): InputFrame[] {
  return createEddieinputParser(availableActions, macros, notation).parse(source).frames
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
