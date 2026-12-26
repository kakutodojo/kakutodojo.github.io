import { Trans, useLingui } from '@lingui/react'
import { MIN_PLAYBACK_LOOP_COUNT } from '@/lib/playback-config-types'
import { preventNumberInputScroll } from '../prevent-number-input-scroll'
import { getPositiveInteger } from '../positive-integer'
import { useSectionEditorActions } from '../use-section-editor-actions'
import type { SectionsChange } from '../use-playback-sections'
import { DEFAULT_PLAYBACK_LOOP_COUNT, FIRST_PLAYBACK_ITEM_NUMBER, PLAYBACK_BLOCK_KIND, PLAYBACK_BLOCK_NUMBER_SEPARATOR } from '../constants'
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

const MIN_SECTION_COUNT = 1
const MIN_BLOCKS_PER_SECTION = 1

export const SectionEditor = memo(function SectionEditor({ section, sectionIndex, sectionCount, onSectionsChange }: SectionEditorProps) {
  const { i18n } = useLingui()
  const sectionNumber = sectionIndex + FIRST_PLAYBACK_ITEM_NUMBER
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
              {i18n.t('training.section.numbered', { number: sectionNumber })}
            </button>
          </h2>
          <DurationSummary range={durationRange} fps={fps} />
        </div>
        <label className="loop-count">
          <Trans id="training.editor.loops" />
          <input type="number" min={MIN_PLAYBACK_LOOP_COUNT} value={section.loopCount} onWheel={preventNumberInputScroll} onChange={(event) => {
            actions.setLoopCount(getPositiveInteger(event.target.value))
          }} />
        </label>
        <button className="remove-section" type="button" disabled={sectionCount === MIN_SECTION_COUNT} onClick={actions.removeSection}><Trans id="training.section.remove" /></button>
      </header>
      <div id={contentId} className="section-content" hidden={!isOpen}>
        {section.loopCount > DEFAULT_PLAYBACK_LOOP_COUNT && <DeferredTextarea className="section-description" wrap="off" placeholder={i18n.t('training.section.description')} ariaLabel={i18n.t('training.editor.itemDescription', { title: i18n.t('training.section.numbered', { number: sectionNumber }) })} value={section.description} onValueChange={actions.setDescription} />}
        <div className="sequence-list" aria-label={i18n.t('training.section.blocks', { section: sectionNumber })}>
          {section.blocks.map((block, blockIndex) => block.kind === PLAYBACK_BLOCK_KIND.sequence
            ? <SequenceEditor
                key={block.sequence.id}
                title={i18n.t('training.sequence.numbered', { number: [sectionNumber, blockIndex + FIRST_PLAYBACK_ITEM_NUMBER].join(PLAYBACK_BLOCK_NUMBER_SEPARATOR) })}
                sequence={block.sequence}
                onSequenceChange={(update) => actions.updateSequence(block.sequence.id, update)}
                onRemove={() => actions.removeBlock(block.sequence.id)}
                removeDisabled={section.blocks.length === MIN_BLOCKS_PER_SECTION}
                onAddAlternative={() => actions.convertSequenceToMixup(block.sequence.id)}
              />
            : <MixupEditor key={block.id} mixup={block} sectionIndex={sectionIndex} blockIndex={blockIndex} actions={actions} />)}
          <button className="add-sequence" type="button" onClick={actions.addSequence}><Trans id="training.section.addSequence" /></button>
          <PreviewPanel gameId={gameId} scheme={scheme} macros={macros} side={side} sections={previewSections} order={inputHistoryOrder} fps={fps} sectionNumberOffset={sectionIndex} showSectionNumber={false} />
        </div>
      </div>
    </section>
  )
})
