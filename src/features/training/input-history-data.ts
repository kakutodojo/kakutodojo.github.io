import { SIMULTANEOUS_INPUT_SEPARATOR, type InputFrame, type InputHistoryEntry } from '../../lib/eddieinput'
import { createSchemeEddieinputParser, getNonPhysicalActions } from './input-actions'
import type { InputScheme } from './types'

export type InputHistorySegment = { source: string; mixupLabel?: string }
export type HighlightedInputHistoryEntry = InputHistoryEntry & { mixupLabel?: string }

function groupInputHistory(frames: InputFrame[], mixupLabels: Array<string | undefined>) {
  return frames.reduce<HighlightedInputHistoryEntry[]>((history, frame, index) => {
    const previous = history.at(-1)
    const mixupLabel = mixupLabels[index]
    const sameDirection = previous?.direction === frame.direction
    const sameActions = previous?.actions.join(SIMULTANEOUS_INPUT_SEPARATOR) === frame.actions.join(SIMULTANEOUS_INPUT_SEPARATOR)

    if (previous && sameDirection && sameActions && previous.mixupLabel === mixupLabel) {
      previous.frames += 1
      return history
    }

    history.push({ ...frame, frames: 1, ...(mixupLabel === undefined ? {} : { mixupLabel }) })
    return history
  }, [])
}

// Reuse the parser to carry held inputs across segments.
function parseInputHistory(source: string | undefined, segments: InputHistorySegment[] | undefined, scheme: InputScheme, macros: Record<string, string>) {
  const parser = createSchemeEddieinputParser(scheme, macros)
  const nonPhysicalActions = getNonPhysicalActions(scheme)
  const frames: InputFrame[] = []
  const mixupLabels: Array<string | undefined> = []

  for (const segment of segments ?? [{ source: source ?? '' }]) {
    for (const frame of parser.parse(segment.source).frames) {
      frames.push({ ...frame, actions: frame.actions.filter((action) => !nonPhysicalActions.has(action)) })
      mixupLabels.push(segment.mixupLabel)
    }
  }

  return { frames, mixupLabels }
}

export function getInputHistoryEntries(source: string | undefined, segments: InputHistorySegment[] | undefined, scheme: InputScheme, macros: Record<string, string>) {
  const { frames, mixupLabels } = parseInputHistory(source, segments, scheme, macros)
  return groupInputHistory(frames, mixupLabels)
}
