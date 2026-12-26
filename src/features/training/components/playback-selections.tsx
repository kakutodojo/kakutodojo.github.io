import { useLingui } from '@lingui/react'
import { formatDecimal } from '@/i18n/format'
import { getSelectedPathProbability } from '../playback-preview'
import { FIRST_PLAYBACK_ITEM_NUMBER, MIN_MIXUP_OPTIONS, PERCENTAGE_SCALE, PLAYBACK_BLOCK_KIND } from '../constants'
import type { InputSection } from '../types'
import { CollapsiblePanel } from './collapsible-panel'
import { MixupOptionSelector } from './mixup-option-selector'
import { useMixupSelections } from './mixup-selection-context'

const PROBABILITY_DECIMAL_PLACES = 2

type PlaybackSelectionsProps = {
  sections: InputSection[]
  sectionNumberOffset?: number
  showSectionNumber?: boolean
  defaultOpen?: boolean
}

export function PlaybackSelections({ sections, sectionNumberOffset = 0, showSectionNumber = true, defaultOpen = false }: PlaybackSelectionsProps) {
  const { i18n } = useLingui()
  const { selections } = useMixupSelections()
  const hasSelections = sections.some((section) => section.blocks.some((block) => block.kind === PLAYBACK_BLOCK_KIND.mixup && block.options.length >= MIN_MIXUP_OPTIONS))
  if (!hasSelections) return null

  const probability = getSelectedPathProbability(sections, selections)

  return <CollapsiblePanel className="playback-selections" summary={i18n.t('training.playback.branchSelections')} defaultOpen={defaultOpen}>
    <div className="playback-selections-content">
      <strong className="path-probability">{i18n.t('training.playback.pathProbability', { percentage: formatDecimal(i18n, probability * PERCENTAGE_SCALE, PROBABILITY_DECIMAL_PLACES) })}</strong>
      {sections.flatMap((section, sectionIndex) => section.blocks.map((block, blockIndex) => block.kind === PLAYBACK_BLOCK_KIND.mixup && block.options.length >= MIN_MIXUP_OPTIONS
        ? <MixupOptionSelector key={`${section.id}-${block.id}`} sectionId={section.id} loopCount={section.loopCount} mixup={block} sectionNumber={sectionIndex + FIRST_PLAYBACK_ITEM_NUMBER + sectionNumberOffset} mixupNumber={blockIndex + FIRST_PLAYBACK_ITEM_NUMBER} showSectionNumber={showSectionNumber} />
        : null))}
    </div>
  </CollapsiblePanel>
}
