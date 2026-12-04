import { memo, type ReactNode } from 'react'
import { mirrorDirection, SIMULTANEOUS_INPUT_SEPARATOR } from '../../../lib/eddieinput'
import { ACTION_STYLE_SURFACE, getActionStyleClass } from '../../../lib/action-style-class'
import { DEFAULT_FRAMES_PER_SECOND, INPUT_HISTORY_ORDER, PLAYER_SIDE } from '../constants'
import { formatDurationRange, type FrameRange } from '../playback-duration'
import type { InputHistoryOrder, InputScheme, PlayerSide } from '../types'
import { getActionNotationLabels } from '../game-bindings'
import { getParseErrorMessage } from '../input-actions'
import { getInputHistoryEntries, type HighlightedInputHistoryEntry, type InputHistorySegment } from '../input-history-data'

export { getInputHistoryEntries } from '../input-history-data'
export type { InputHistorySegment } from '../input-history-data'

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
  fps?: number
  durationRange?: FrameRange
  highlightMixups?: boolean
}

export const InputHistory = memo(function InputHistory({ gameId, source, scheme, macros, side, order, heading = 'Input history', showHeading = true, segments, fps = DEFAULT_FRAMES_PER_SECOND, durationRange, highlightMixups = true }: InputHistoryProps) {
  const actionLabels = getActionNotationLabels(scheme)
  let inputHistory: HighlightedInputHistoryEntry[] = []
  let inputError: string | undefined

  try {
    inputHistory = getInputHistoryEntries(source, segments, scheme, macros)
  } catch (error) {
    inputError = getParseErrorMessage(error)
  }

  const displayedInputHistory = order === INPUT_HISTORY_ORDER.topToBottom ? inputHistory : [...inputHistory].reverse()
  const selectedFrames = inputHistory.reduce((total, entry) => total + entry.frames, 0)
  const totalRange = durationRange ?? { min: selectedFrames, max: selectedFrames }
  const showTotal = !inputError && displayedInputHistory.length > 0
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

        return <li className={highlightMixups && entry.mixupLabel ? 'mixup-history-entry' : undefined} key={`${entry.direction}-${entry.actions.join(SIMULTANEOUS_INPUT_SEPARATOR)}-${index}`} title={entry.mixupLabel}>
          <span className="history-frames">{entry.frames}F</span>
          <span className="history-direction" aria-label={directionInput?.label ?? direction} title={directionInput?.label ?? direction}>{directionInput?.symbol ?? direction}</span>
          <span className="history-actions">
            {entry.actions.length > 0 ? entry.actions.map((action, actionIndex) => <span className="action-wrap" key={`${action}-${actionIndex}`}><span className={`action ${getActionStyleClass(ACTION_STYLE_SURFACE.action, gameId, scheme.styleId ?? scheme.id, action)}`}>{actionLabels[action] ?? action}</span></span>) : '—'}
          </span>
        </li>
      })}
    </ol>
  }

  return (
    <section className="input-history" aria-live="polite">
      {showHeading && <h3>{heading}</h3>}
      {historyContent}
      {showTotal && <p className="input-history-total">
        <span>Total</span>
        <strong>{formatDurationRange(totalRange, fps)}</strong>
        {totalRange.min !== totalRange.max && <span className="input-history-selected-path">Selected path: {formatDurationRange({ min: selectedFrames, max: selectedFrames }, fps)}</span>}
      </p>}
    </section>
  )
})
