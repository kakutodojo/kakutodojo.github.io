import { Fragment } from 'react'
import { mirrorDirection } from '@/lib/eddieinput'
import { ACTION_STYLE_SURFACE, getActionStyleClass } from '@/lib/action-style-class'
import { getCompactInputGroups } from '../compact-input'
import { getActionNotationLabels } from '../game-bindings'
import { getParseErrorMessage } from '../input-actions'
import { PLAYER_SIDE } from '../constants'
import { INPUT_REF_KIND } from '@/lib/eddieinput-types'
import { MOTION_MARKER, type MotionGroup, type MotionMarker, type MotionToken } from '../input-motion-groups'
import type { InputScheme, PlayerSide } from '../types'

const MOTION_MARKER_LABELS = {
  [MOTION_MARKER.hold]: 'Hold',
  [MOTION_MARKER.compactHold]: 'Hold',
  [MOTION_MARKER.release]: 'Release',
} as const satisfies Record<MotionMarker, string>

type MotionGroupChipsProps = {
  gameId: string
  scheme: InputScheme
  side: PlayerSide
  tokens: readonly (MotionToken & { separatorBefore?: string })[]
  className?: string
}

export function MotionGroupChips({ gameId, scheme, side, tokens, className = 'compact-input-group' }: MotionGroupChipsProps) {
  const actionLabels = getActionNotationLabels(scheme)

  return <span className={className}>
    {tokens.map((token, index) => {
      const key = `${token.id}-${token.marker ?? 'plain'}-${index}`
      const markerLabel = token.marker === undefined ? undefined : MOTION_MARKER_LABELS[token.marker]
      const marker = token.marker === undefined ? null : <span className={`input-marker is-${token.marker}`} aria-hidden="true" />

      if (token.kind === INPUT_REF_KIND.direction) {
        const displayedDirection = side === PLAYER_SIDE.playerTwo ? mirrorDirection(token.id, scheme.directionNotation) : token.id
        const directionInput = scheme.directionNotation.directions.find((item) => item.id === displayedDirection)
        const label = directionInput?.label ?? displayedDirection
        const ariaLabel = markerLabel === undefined ? label : `${markerLabel} ${label}`

        return <span className="compact-input-direction" key={key} aria-label={ariaLabel} title={ariaLabel}>
          {marker}{directionInput?.symbol ?? displayedDirection}
        </span>
      }

      const notation = actionLabels[token.id] ?? token.id
      const ariaLabel = markerLabel === undefined ? undefined : `${markerLabel} ${notation}`

      return <Fragment key={key}>
        {token.separatorBefore && <span className="compact-input-separator">{token.separatorBefore}</span>}
        <span
          className={`action compact-input-action ${getActionStyleClass(ACTION_STYLE_SURFACE.action, gameId, scheme.styleId ?? scheme.id, token.id)}`}
          aria-label={ariaLabel}
        >{marker}{notation}</span>
      </Fragment>
    })}
  </span>
}

type CompactInputViewProps = {
  gameId: string
  scheme: InputScheme
  side: PlayerSide
  result: CompactInputResult
  title?: string
  mixupLabel?: string
  highlightMixups?: boolean
  ariaLabel?: string
}

type CompactInputResult = {
  groups: MotionGroup[]
  error?: string
}

export function getCompactInputResult(source: string | undefined, scheme: InputScheme, macros: Record<string, string>): CompactInputResult {
  try {
    return { groups: getCompactInputGroups(source, scheme, macros) }
  } catch (parseError) {
    return { groups: [], error: getParseErrorMessage(parseError) }
  }
}

export function CompactInputView({ gameId, scheme, side, result: { groups, error }, title, mixupLabel, highlightMixups = true, ariaLabel }: CompactInputViewProps) {
  if (error) return <p className="input-error">{error}</p>
  if (groups.length === 0) return null

  return <ol className="compact-inputs" aria-label={ariaLabel} title={title ?? mixupLabel}>
    <li className={`compact-input-row${highlightMixups && mixupLabel ? ' is-highlighted' : ''}`}>
      {groups.map((group, groupIndex) => {
        const previousGroup = groups[groupIndex - 1]
        const showSeparator = previousGroup !== undefined && previousGroup.tokens.some((token) => token.kind === INPUT_REF_KIND.action)

        return <Fragment key={groupIndex}>
          {showSeparator && <span className="compact-input-separator" aria-hidden="true">&gt;</span>}
          <MotionGroupChips gameId={gameId} scheme={scheme} side={side} tokens={group.tokens} />
        </Fragment>
      })}
    </li>
  </ol>
}
