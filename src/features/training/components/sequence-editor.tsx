import { memo, useId, useMemo } from 'react'
import { preventNumberInputScroll } from '../prevent-number-input-scroll'
import { getPositiveInteger } from '../positive-integer'
import { getSequenceDurationRange } from '../playback-duration'
import { getOptionPercentage } from '../playback-preview'
import { useCollapsibleState } from '../use-collapsible-state'
import type { InputSequence } from '../types'
import { DeferredTextarea } from './deferred-textarea'
import { DurationSummary } from './duration-summary'
import { SequenceInput } from './sequence-input'
import { SequencePreview } from './sequence-preview'
import { useTrainingInput } from './training-input-context'

type SequenceEditorProps = {
  title: string
  sequence: InputSequence
  weight?: number
  totalWeight?: number
  onSequenceChange: (update: (sequence: InputSequence) => InputSequence) => void
  onWeightChange?: (weight: number) => void
  onRemove: () => void
  removeDisabled?: boolean
  onAddAlternative?: () => void
  defaultOpen?: boolean
}

function SequenceEditorComponent({ title, sequence, weight, totalWeight, onSequenceChange, onWeightChange, onRemove, removeDisabled = false, onAddAlternative, defaultOpen = true }: SequenceEditorProps) {
  const { gameId, scheme, macros, side, inputHistoryOrder, fps } = useTrainingInput()
  const { isOpen, hasBeenOpened, toggle } = useCollapsibleState(defaultOpen)
  const titleId = useId()
  const contentId = useId()
  const durationRange = useMemo(() => getSequenceDurationRange(sequence, scheme, macros), [macros, scheme, sequence])
  const showWeight = weight !== undefined && totalWeight !== undefined && onWeightChange

  return (
    <section className="sequence-panel" aria-labelledby={titleId}>
      <div className="sequence-title-row">
        <div className="sequence-title-heading">
          <h3 id={titleId}>
            <button className="collapse-toggle" type="button" aria-expanded={isOpen} aria-controls={contentId} onClick={toggle}>
              <span className="collapse-indicator" aria-hidden="true" />
              {title}
            </button>
          </h3>
          <DurationSummary range={durationRange} fps={fps} />
        </div>
        <div className="sequence-title-actions">
          {onAddAlternative && <button className="add-sequence" type="button" onClick={onAddAlternative}>+ Add alternative</button>}
          <button className="remove-sequence" type="button" disabled={removeDisabled} onClick={onRemove}>Remove</button>
        </div>
      </div>
      <div id={contentId} className="sequence-content" hidden={!isOpen}>
        {hasBeenOpened && <>
          <DeferredTextarea className="sequence-description" wrap="off" placeholder="Sequence description" ariaLabel={`${title} description`} value={sequence.description} onValueChange={(description) => onSequenceChange((current) => ({ ...current, description }))} />
          <header className="sequence-header">
            <label className="loop-count">
              Loops
              <input type="number" min="1" step="1" value={sequence.loops} onWheel={preventNumberInputScroll} onChange={(event) => onSequenceChange((current) => ({ ...current, loops: getPositiveInteger(event.target.value) }))} />
            </label>
            {showWeight && <>
              <label className="sequence-weight">
                Weight
                <input type="number" min="1" step="1" value={weight} onWheel={preventNumberInputScroll} onChange={(event) => onWeightChange(getPositiveInteger(event.target.value))} />
              </label>
              <span className="weight-summary">Weight {weight} out of {totalWeight} ({getOptionPercentage(weight, totalWeight)}%)</span>
            </>}
          </header>
          <SequenceInput
            source={sequence.source}
            onSourceChange={(source) => onSequenceChange((current) => ({ ...current, source }))}
            preview={<SequencePreview
              gameId={gameId}
              source={sequence.source}
              title={sequence.description || title}
              loops={sequence.loops}
              scheme={scheme}
              macros={macros}
              side={side}
              order={inputHistoryOrder}
              fps={fps}
              invalid={Boolean(sequence.source) && durationRange === undefined}
            />}
          />
        </>}
      </div>
    </section>
  )
}

export const SequenceEditor = memo(SequenceEditorComponent, (previous, next) => (
  previous.title === next.title
  && previous.sequence === next.sequence
  && previous.weight === next.weight
  && previous.totalWeight === next.totalWeight
  && previous.removeDisabled === next.removeDisabled
  && previous.defaultOpen === next.defaultOpen
))
