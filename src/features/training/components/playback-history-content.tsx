import { getPlaybackPreviewSegments, getSelectedPathProbability } from '../playback-preview'
import { PLAYBACK_BLOCK_KIND } from '../constants'
import type { InputHistoryOrder, InputScheme, InputSection, PlayerSide } from '../types'
import { getInputHistoryError, InputHistory } from './input-history'
import { MixupOptionSelector } from './mixup-option-selector'
import { useMixupSelections } from './mixup-selection-context'

const PERCENTAGE_SCALE = 100
const PROBABILITY_DECIMAL_PLACES = 2
const MIN_MIXUP_OPTIONS = 2
const FIRST_SECTION_NUMBER = 1

type PlaybackHistoryContentProps = {
  gameId: string
  scheme: InputScheme
  sections: InputSection[]
  macros: Record<string, string>
  side: PlayerSide
  order: InputHistoryOrder
  sectionNumberOffset: number
  showSectionNumber: boolean
}

export function PlaybackHistoryContent({ gameId, scheme, sections, macros, side, order, sectionNumberOffset, showSectionNumber }: PlaybackHistoryContentProps) {
  const { selections } = useMixupSelections()
  const segments = getPlaybackPreviewSegments(sections, selections)
  const inputError = getInputHistoryError(undefined, segments, scheme, macros)
  const probability = inputError ? 0 : getSelectedPathProbability(sections, selections)

  return <div className="playback-history-content">
    {!inputError && <>
      <strong className="path-probability">{(probability * PERCENTAGE_SCALE).toFixed(PROBABILITY_DECIMAL_PLACES)}% path probability</strong>
      {sections.flatMap((section, sectionIndex) => section.blocks.map((block) => block.kind === PLAYBACK_BLOCK_KIND.mixup && block.options.length >= MIN_MIXUP_OPTIONS
        ? <MixupOptionSelector key={`${section.id}-${block.id}`} sectionId={section.id} loopCount={section.loopCount} mixup={block} sectionNumber={sectionIndex + FIRST_SECTION_NUMBER + sectionNumberOffset} showSectionNumber={showSectionNumber} />
        : null))}
    </>}
    <InputHistory gameId={gameId} segments={segments} scheme={scheme} macros={macros} side={side} order={order} showHeading={false} validationError={inputError} />
  </div>
}
