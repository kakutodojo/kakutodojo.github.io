import type { MixupBlock } from '../types'
import type { SectionEditorActions } from '../use-section-editor-actions'
import { DeferredTextarea } from './deferred-textarea'
import { SequenceEditor } from './sequence-editor'

type MixupEditorProps = {
  mixup: MixupBlock
  sectionIndex: number
  blockIndex: number
  actions: SectionEditorActions
}

export function MixupEditor({ mixup, sectionIndex, blockIndex, actions }: MixupEditorProps) {
  const totalWeight = mixup.options.reduce((total, option) => total + option.weight, 0)
  const title = `Mixup ${sectionIndex + 1}.${blockIndex + 1}`

  return <section className="mixup-panel">
    <header className="sequence-title-row">
      <h3>{title}</h3>
      <button className="remove-sequence" type="button" onClick={() => actions.removeMixup(mixup.id)}>Remove mixup</button>
    </header>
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
    />)}
    <button className="add-sequence" type="button" onClick={() => actions.addMixupOption(mixup.id)}>+ Add option</button>
  </section>
}
