import { Trans, useLingui } from '@lingui/react'
import { useId, useMemo } from 'react'
import { FIRST_PLAYBACK_ITEM_NUMBER, PLAYBACK_BLOCK_NUMBER_SEPARATOR } from '../constants'
import { getMixupDurationRange } from '../playback-duration'
import { getMixupTotalWeight } from '../playback-preview'
import { useCollapsibleState } from '../use-collapsible-state'
import type { MixupBlock } from '../types'
import type { SectionEditorActions } from '../use-section-editor-actions'
import { DeferredTextarea } from './deferred-textarea'
import { SequenceEditor } from './sequence-editor'
import { SequenceEditorHeading } from './sequence-editor-heading'
import { useTrainingInput } from './training-input-context'

// Large presets can mount dozens of option editors at once.
const MAX_AUTO_EXPANDED_OPTIONS = 8

type MixupEditorProps = {
  mixup: MixupBlock
  sectionIndex: number
  blockIndex: number
  actions: SectionEditorActions
}

export function MixupEditor({ mixup, sectionIndex, blockIndex, actions }: MixupEditorProps) {
  const { i18n } = useLingui()
  const { scheme, macros, fps } = useTrainingInput()
  const { isOpen, toggle } = useCollapsibleState(true)
  const titleId = useId()
  const contentId = useId()
  const totalWeight = getMixupTotalWeight(mixup)
  const durationRange = useMemo(() => getMixupDurationRange(mixup, scheme, macros), [macros, mixup, scheme])
  const optionsExpanded = mixup.options.length <= MAX_AUTO_EXPANDED_OPTIONS
  const number = [sectionIndex + FIRST_PLAYBACK_ITEM_NUMBER, blockIndex + FIRST_PLAYBACK_ITEM_NUMBER].join(PLAYBACK_BLOCK_NUMBER_SEPARATOR)
  const title = i18n.t('training.mixup.numbered', { number })

  return <section className="mixup-panel" aria-labelledby={titleId}>
    <header className="sequence-title-row">
      <SequenceEditorHeading title={title} titleId={titleId} contentId={contentId} isOpen={isOpen} toggle={toggle} durationRange={durationRange} fps={fps} />
      <button className="remove-sequence" type="button" onClick={() => actions.removeMixup(mixup.id)}><Trans id="training.mixup.remove" /></button>
    </header>
    <div id={contentId} className="mixup-content" hidden={!isOpen}>
      <DeferredTextarea className="sequence-description" wrap="off" placeholder={i18n.t('training.mixup.description')} ariaLabel={i18n.t('training.editor.itemDescription', { title })} value={mixup.description} onValueChange={(description) => actions.updateMixupDescription(mixup.id, description)} />
      {mixup.options.map((option, optionIndex) => <SequenceEditor
        key={option.id}
        title={i18n.t('training.mixup.optionLabel', { mixup: title, option: optionIndex + FIRST_PLAYBACK_ITEM_NUMBER })}
        sequence={option.sequence}
        weight={option.weight}
        totalWeight={totalWeight}
        onSequenceChange={(update) => actions.updateMixupOptionSequence(mixup.id, option.id, update)}
        onWeightChange={(weight) => actions.updateMixupOptionWeight(mixup.id, option.id, weight)}
        onRemove={() => actions.removeMixupOption(mixup.id, option.id)}
        defaultOpen={optionsExpanded}
      />)}
      <button className="add-sequence" type="button" onClick={() => actions.addMixupOption(mixup.id)}><Trans id="training.mixup.addOption" /></button>
    </div>
  </section>
}
