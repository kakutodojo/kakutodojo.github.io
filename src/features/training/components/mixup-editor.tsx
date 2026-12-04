import { useId, useMemo } from 'react'
import { getMixupDurationRange } from '../playback-duration'
import { getMixupTotalWeight } from '../playback-preview'
import { useCollapsibleState } from '../use-collapsible-state'
import type { MixupBlock } from '../types'
import type { SectionEditorActions } from '../use-section-editor-actions'
import { DeferredTextarea } from './deferred-textarea'
import { DurationSummary } from './duration-summary'
import { SequenceEditor } from './sequence-editor'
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
  const { scheme, macros, fps } = useTrainingInput()
  const { isOpen, toggle } = useCollapsibleState(true)
  const titleId = useId()
  const contentId = useId()
  const totalWeight = getMixupTotalWeight(mixup)
  const durationRange = useMemo(() => getMixupDurationRange(mixup, scheme, macros), [macros, mixup, scheme])
  const optionsExpanded = mixup.options.length <= MAX_AUTO_EXPANDED_OPTIONS
  const title = `Mixup ${sectionIndex + 1}.${blockIndex + 1}`

  return <section className="mixup-panel" aria-labelledby={titleId}>
    <header className="sequence-title-row">
      <div className="sequence-title-heading">
        <h3 id={titleId}>
          <button className="collapse-toggle" type="button" aria-expanded={isOpen} aria-controls={contentId} onClick={toggle}>
            <span className="collapse-indicator" aria-hidden="true" />
            {title}
          </button>
        </h3>
        <DurationSummary range={durationRange} fps={fps} />
      </div>
      <button className="remove-sequence" type="button" onClick={() => actions.removeMixup(mixup.id)}>Remove mixup</button>
    </header>
    <div id={contentId} className="mixup-content" hidden={!isOpen}>
      <DeferredTextarea className="sequence-description" wrap="off" placeholder="Mixup description" ariaLabel={`${title} description`} value={mixup.description} onValueChange={(description) => actions.updateMixupDescription(mixup.id, description)} />
      {mixup.options.map((option, optionIndex) => <SequenceEditor
        key={option.id}
        title={`${title}, option ${optionIndex + 1}`}
        sequence={option.sequence}
        weight={option.weight}
        totalWeight={totalWeight}
        onSequenceChange={(update) => actions.updateMixupOptionSequence(mixup.id, option.id, update)}
        onWeightChange={(weight) => actions.updateMixupOptionWeight(mixup.id, option.id, weight)}
        onRemove={() => actions.removeMixupOption(mixup.id, option.id)}
        defaultOpen={optionsExpanded}
      />)}
      <button className="add-sequence" type="button" onClick={() => actions.addMixupOption(mixup.id)}>+ Add option</button>
    </div>
  </section>
}
