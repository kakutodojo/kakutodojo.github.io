import { memo } from 'react'
import { preventNumberInputScroll } from '../prevent-number-input-scroll'
import { getPositiveInteger } from '../positive-integer'
import type { InputSequence } from '../types'
import { DeferredTextarea } from './deferred-textarea'
import { SequenceInput } from './sequence-input'

const PERCENTAGE_SCALE = 100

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
}

function SequenceEditorComponent({ title, sequence, weight, totalWeight, onSequenceChange, onWeightChange, onRemove, removeDisabled = false, onAddAlternative }: SequenceEditorProps) {
  const showWeight = weight !== undefined && totalWeight !== undefined && onWeightChange

  return (
    <section className="sequence-panel">
      <div className="sequence-title-row">
        <h3>{title}</h3>
        <div>
          {onAddAlternative && <button className="add-sequence" type="button" onClick={onAddAlternative}>+ Add alternative</button>}
          <button className="remove-sequence" type="button" disabled={removeDisabled} onClick={onRemove}>Remove</button>
        </div>
      </div>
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
          <span className="weight-summary">Weight {weight} out of {totalWeight} ({Math.round((weight / totalWeight) * PERCENTAGE_SCALE)}%)</span>
        </>}
      </header>
      <SequenceInput source={sequence.source} onSourceChange={(source) => onSequenceChange((current) => ({ ...current, source }))} />
    </section>
  )
}

export const SequenceEditor = memo(SequenceEditorComponent, (previous, next) => (
  previous.title === next.title
  && previous.sequence === next.sequence
  && previous.weight === next.weight
  && previous.totalWeight === next.totalWeight
  && previous.removeDisabled === next.removeDisabled
))
