import { memo, type ReactNode } from 'react'
import { mirrorDirection, parseEddieinput, SIMULTANEOUS_INPUT_SEPARATOR, type InputFrame, type InputHistoryEntry } from '../../../lib/eddieinput'
import { INPUT_HISTORY_ORDER, PLAYER_SIDE, SPECIAL_INPUT_ACTIONS } from '../constants'
import { getAvailableInputActions } from '../input-actions'
import type { InputHistoryOrder, InputScheme, PlayerSide } from '../types'

export type InputHistoryProps = {
  gameId: string
  source?: string
  scheme: InputScheme
  macros: Record<string, string>
  side: PlayerSide
  order: InputHistoryOrder
  heading?: string
  showHeading?: boolean
  segments?: InputHistorySegment[]
}

export type InputHistorySegment = { source: string; mixupLabel?: string }
type HighlightedInputHistoryEntry = InputHistoryEntry & { mixupLabel?: string }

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

export function getInputHistoryEntries(source: string | undefined, segments: InputHistorySegment[] | undefined, scheme: InputScheme, macros: Record<string, string>) {
  const inputSegments = segments ?? [{ source: source ?? '' }]
  const availableActions = getAvailableInputActions(scheme)
  const nonPhysicalActions = new Set([...SPECIAL_INPUT_ACTIONS, ...(scheme.specialActions ?? [])].map((action) => action.toUpperCase()))
  const mixupLabels = inputSegments.flatMap((segment) => parseEddieinput(segment.source, availableActions, macros, scheme.directionNotation).map(() => segment.mixupLabel))
  const inputSource = inputSegments.map((segment) => segment.source).filter(Boolean).join('\n')
  const frames = parseEddieinput(inputSource, availableActions, macros, scheme.directionNotation)
    .map((frame) => ({ ...frame, actions: frame.actions.filter((action) => !nonPhysicalActions.has(action)) }))
  return groupInputHistory(frames, mixupLabels)
}

export const InputHistory = memo(function InputHistory({ gameId, source, scheme, macros, side, order, heading = 'Input history', showHeading = true, segments }: InputHistoryProps) {
  let inputHistory: HighlightedInputHistoryEntry[] = []
  let inputError: string | undefined

  try {
    inputHistory = getInputHistoryEntries(source, segments, scheme, macros)
  } catch (error) {
    inputError = error instanceof Error ? error.message : 'The input could not be parsed.'
  }

  const displayedInputHistory = order === INPUT_HISTORY_ORDER.topToBottom ? inputHistory : [...inputHistory].reverse()
  let historyContent: ReactNode

  if (inputError) {
    historyContent = <p className="input-error">{inputError}</p>
  } else if (displayedInputHistory.length === 0) {
    historyContent = <p className="input-empty">Enter an input sequence to see its frames.</p>
  } else {
    historyContent = <ol>
      {displayedInputHistory.map((entry, index) => {
        const direction = side === PLAYER_SIDE.playerTwo ? mirrorDirection(entry.direction, scheme.directionNotation) : entry.direction
        const directionInput = scheme.directionNotation.directions.find((item) => item.id === direction)

        return <li className={entry.mixupLabel ? 'mixup-history-entry' : undefined} key={`${entry.direction}-${entry.actions.join(SIMULTANEOUS_INPUT_SEPARATOR)}-${index}`} title={entry.mixupLabel}>
          <span className="history-frames">{entry.frames}F</span>
          <span className="history-direction" aria-label={directionInput?.label ?? direction} title={directionInput?.label ?? direction}>{directionInput?.symbol ?? direction}</span>
          <span className="history-actions">
            {entry.actions.length > 0 ? entry.actions.map((action, actionIndex) => <span className="action-wrap" key={`${action}-${actionIndex}`}><span className={`action action-${gameId}-${scheme.styleId ?? scheme.id}-${action.toLowerCase()}`}>{action}</span></span>) : '—'}
          </span>
        </li>
      })}
    </ol>
  }

  return (
    <section className="input-history" aria-live="polite">
      {showHeading && <h3>{heading}</h3>}
      {historyContent}
    </section>
  )
})
