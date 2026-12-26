import { useLingui } from '@lingui/react'
import { useMemo } from 'react'
import { getPlaybackDurationRange } from '../playback-duration'
import { getPlaybackPreviewSegments } from '../playback-preview'
import { DEFAULT_FRAMES_PER_SECOND } from '../constants'
import type { InputHistoryOrder, InputScheme, InputSection, PlayerSide } from '../types'
import { InputHistory } from './input-history'
import { useMixupSelections } from './mixup-selection-context'

type PlaybackHistoryContentProps = {
  gameId: string
  scheme: InputScheme
  sections: InputSection[]
  macros: Record<string, string>
  side: PlayerSide
  order: InputHistoryOrder
  fps?: number
  highlightMixups?: boolean
}

export function PlaybackHistoryContent({ gameId, scheme, sections, macros, side, order, fps = DEFAULT_FRAMES_PER_SECOND, highlightMixups = true }: PlaybackHistoryContentProps) {
  const { i18n } = useLingui()
  const { selections } = useMixupSelections()
  const segments = useMemo(() => getPlaybackPreviewSegments(sections, selections, i18n), [sections, selections, i18n])
  const durationRange = useMemo(() => getPlaybackDurationRange(sections, scheme, macros), [macros, scheme, sections])

  return <div className="playback-history-content">
    <InputHistory gameId={gameId} segments={segments} scheme={scheme} macros={macros} side={side} order={order} fps={fps} durationRange={durationRange} highlightMixups={highlightMixups} />
  </div>
}
