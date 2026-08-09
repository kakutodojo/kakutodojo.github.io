import { preventNumberInputScroll } from '../prevent-number-input-scroll'
import { getPositiveInteger } from '../positive-integer'
import { useSectionEditorActions } from '../use-section-editor-actions'
import type { SectionsChange } from '../use-playback-sections'
import { PLAYBACK_BLOCK_KIND } from '../constants'
import type { InputSection } from '../types'
import { memo } from 'react'
import { DeferredTextarea } from './deferred-textarea'
import { MixupEditor } from './mixup-editor'
import { PlaybackHistory } from './playback-history'
import { SequenceEditor } from './sequence-editor'
import { useTrainingInput } from './training-input-context'

type SectionEditorProps = {
  section: InputSection
  sectionIndex: number
  sectionCount: number
  onSectionsChange: SectionsChange
}

export const SectionEditor = memo(function SectionEditor({ section, sectionIndex, sectionCount, onSectionsChange }: SectionEditorProps) {
  const { gameId, scheme, macros, side, inputHistoryOrder } = useTrainingInput()
  const actions = useSectionEditorActions(section.id, onSectionsChange)

  return (
    <section className="input-section">
      <header className="section-header">
        <h2>Section {sectionIndex + 1}</h2>
        <label className="loop-count">
          Loops
          <input type="number" min="1" step="1" value={section.loopCount} onWheel={preventNumberInputScroll} onChange={(event) => {
            actions.setLoopCount(getPositiveInteger(event.target.value))
          }} />
        </label>
        <button className="remove-section" type="button" disabled={sectionCount === 1} onClick={actions.removeSection}>Remove section</button>
      </header>
      {section.loopCount > 1 && <DeferredTextarea className="section-description" wrap="off" placeholder="Section description" ariaLabel={`Section ${sectionIndex + 1} description`} value={section.description} onValueChange={actions.setDescription} />}
      <div className="sequence-list" aria-label={`Section ${sectionIndex + 1} blocks`}>
        {section.blocks.map((block, blockIndex) => block.kind === PLAYBACK_BLOCK_KIND.sequence
          ? <SequenceEditor
              key={block.sequence.id}
              title={`Sequence ${sectionIndex + 1}.${blockIndex + 1}`}
              sequence={block.sequence}
              onSequenceChange={(update) => actions.updateSequence(block.sequence.id, update)}
              onRemove={() => actions.removeBlock(block.sequence.id)}
              removeDisabled={section.blocks.length === 1}
              onAddAlternative={() => actions.convertSequenceToMixup(block.sequence.id)}
            />
          : <MixupEditor key={block.id} mixup={block} sectionIndex={sectionIndex} blockIndex={blockIndex} actions={actions} />)}
        <button className="add-sequence" type="button" onClick={actions.addSequence}>+ Add sequence</button>
        <PlaybackHistory gameId={gameId} scheme={scheme} sections={[section]} macros={macros} side={side} order={inputHistoryOrder} defaultOpen={false} sectionNumberOffset={sectionIndex} showSectionNumber={false} />
      </div>
    </section>
  )
})
