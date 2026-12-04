import { preventNumberInputScroll } from '../prevent-number-input-scroll'
import { getPositiveInteger } from '../positive-integer'
import { useSectionEditorActions } from '../use-section-editor-actions'
import type { SectionsChange } from '../use-playback-sections'
import { PLAYBACK_BLOCK_KIND } from '../constants'
import { getSectionDurationRange } from '../playback-duration'
import type { InputSection } from '../types'
import { memo, useId, useMemo } from 'react'
import { DeferredTextarea } from './deferred-textarea'
import { DurationSummary } from './duration-summary'
import { MixupEditor } from './mixup-editor'
import { PreviewPanel } from './preview-panel'
import { SequenceEditor } from './sequence-editor'
import { useTrainingInput } from './training-input-context'
import { useCollapsibleState } from '../use-collapsible-state'

type SectionEditorProps = {
  section: InputSection
  sectionIndex: number
  sectionCount: number
  onSectionsChange: SectionsChange
}

export const SectionEditor = memo(function SectionEditor({ section, sectionIndex, sectionCount, onSectionsChange }: SectionEditorProps) {
  const { gameId, scheme, macros, side, inputHistoryOrder, fps } = useTrainingInput()
  const actions = useSectionEditorActions(section.id, onSectionsChange)
  const { isOpen, toggle } = useCollapsibleState(true)
  const titleId = useId()
  const contentId = useId()
  const durationRange = useMemo(() => getSectionDurationRange(section, scheme, macros), [macros, scheme, section])
  const previewSections = useMemo(() => [section], [section])

  return (
    <section className={`input-section${isOpen ? '' : ' is-collapsed'}`} aria-labelledby={titleId}>
      <header className="section-header">
        <div className="section-title-heading">
          <h2 id={titleId}>
            <button className="collapse-toggle" type="button" aria-expanded={isOpen} aria-controls={contentId} onClick={toggle}>
              <span className="collapse-indicator" aria-hidden="true" />
              Section {sectionIndex + 1}
            </button>
          </h2>
          <DurationSummary range={durationRange} fps={fps} />
        </div>
        <label className="loop-count">
          Loops
          <input type="number" min="1" step="1" value={section.loopCount} onWheel={preventNumberInputScroll} onChange={(event) => {
            actions.setLoopCount(getPositiveInteger(event.target.value))
          }} />
        </label>
        <button className="remove-section" type="button" disabled={sectionCount === 1} onClick={actions.removeSection}>Remove section</button>
      </header>
      <div id={contentId} className="section-content" hidden={!isOpen}>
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
          <PreviewPanel gameId={gameId} scheme={scheme} macros={macros} side={side} sections={previewSections} order={inputHistoryOrder} fps={fps} sectionNumberOffset={sectionIndex} showSectionNumber={false} />
        </div>
      </div>
    </section>
  )
})
