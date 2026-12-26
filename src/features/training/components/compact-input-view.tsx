import type { I18n } from '@lingui/core'
import { useLingui } from '@lingui/react'
import { Fragment } from 'react'
import { mirrorDirection } from '@/lib/eddieinput'
import { ACTION_STYLE_SURFACE, getActionStyleClass } from '@/lib/action-style-class'
import { getCompactInputGroups } from '../compact-input'
import { getActionNotationLabels } from '../game-bindings'
import { PLAYER_SIDE } from '../constants'
import { INPUT_REF_KIND } from '@/lib/eddieinput-types'
import { MOTION_MARKER, type MotionGroup, type MotionToken } from '../input-motion-groups'
import type { InputScheme, PlayerSide } from '../types'
import { InputError } from './input-error'

const describeHold = (i18n: I18n, input: string) => i18n.t('training.compactInputs.hold', { input })
const MARKER_DESCRIBERS = {
  [MOTION_MARKER.hold]: describeHold,
  [MOTION_MARKER.compactHold]: describeHold,
  [MOTION_MARKER.release]: (i18n: I18n, input: string) => i18n.t('training.compactInputs.release', { input }),
}

type MotionGroupChipsProps = {
  gameId: string
  scheme: InputScheme
  side: PlayerSide
  tokens: readonly (MotionToken & { separatorBefore?: string })[]
  className?: string
}

export function MotionGroupChips({ gameId, scheme, side, tokens, className = 'compact-input-group' }: MotionGroupChipsProps) {
  const { i18n } = useLingui()
  const actionLabels = getActionNotationLabels(scheme)

  return <span className={className}>
    {tokens.map((token, index) => {
      const key = `${token.id}-${token.marker ?? 'plain'}-${index}`
      const describeMarked = token.marker === undefined ? undefined : MARKER_DESCRIBERS[token.marker]
      const marker = token.marker === undefined ? null : <span className={`input-marker is-${token.marker}`} aria-hidden="true" />

      if (token.kind === INPUT_REF_KIND.direction) {
        const displayedDirection = side === PLAYER_SIDE.playerTwo ? mirrorDirection(token.id, scheme.directionNotation) : token.id
        const directionInput = scheme.directionNotation.directions.find((item) => item.id === displayedDirection)
        const label = directionInput?.label ?? displayedDirection
        const ariaLabel = describeMarked ? describeMarked(i18n, label) : label

        return <span className="compact-input-direction" key={key} aria-label={ariaLabel} title={ariaLabel}>
          {marker}{directionInput?.symbol ?? displayedDirection}
        </span>
      }

      const notation = actionLabels[token.id] ?? token.id
      const ariaLabel = describeMarked && describeMarked(i18n, notation)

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
  error?: unknown
}

export function getCompactInputResult(source: string | undefined, scheme: InputScheme, macros: Record<string, string>): CompactInputResult {
  try {
    return { groups: getCompactInputGroups(source, scheme, macros) }
  } catch (error) {
    return { groups: [], error }
  }
}

export function CompactInputView({ gameId, scheme, side, result: { groups, error }, title, mixupLabel, highlightMixups = true, ariaLabel }: CompactInputViewProps) {
  if (error !== undefined) return <InputError error={error} />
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
