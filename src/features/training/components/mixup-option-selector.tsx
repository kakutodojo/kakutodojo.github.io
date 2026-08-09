import { getMixupSelectionKey } from '../playback-preview'
import type { MixupBlock } from '../types'
import { useMixupSelections } from './mixup-selection-context'

const PERCENTAGE_SCALE = 100
const FIRST_ITERATION = 1
const MAX_OPTION_DESCRIPTION_LENGTH = 24
const ELLIPSIS = '…'

function getOptionDescription(description: string, optionNumber: number) {
  const value = description || `Option ${optionNumber}`
  return value.length > MAX_OPTION_DESCRIPTION_LENGTH ? `${value.slice(0, MAX_OPTION_DESCRIPTION_LENGTH - ELLIPSIS.length)}${ELLIPSIS}` : value
}

type MixupOptionSelectorProps = {
  sectionId: number
  loopCount: number
  mixup: MixupBlock
  sectionNumber: number
  showSectionNumber: boolean
}

export function MixupOptionSelector({ sectionId, loopCount, mixup, sectionNumber, showSectionNumber }: MixupOptionSelectorProps) {
  const { selections, updateSelections } = useMixupSelections()
  const totalWeight = mixup.options.reduce((total, option) => total + option.weight, 0)
  const mixupLabel = `${showSectionNumber ? `Section ${sectionNumber} ` : ''}mixup`

  const defaultOption = mixup.options[0]
  if (!defaultOption) return null

  return Array.from({ length: loopCount }, (_, iterationIndex) => {
    const selectionKey = getMixupSelectionKey(sectionId, mixup.id, iterationIndex)
    const selectedOptionId = selections[selectionKey] ?? defaultOption.id
    const iterationLabel = loopCount > FIRST_ITERATION ? ` · Iteration ${iterationIndex + FIRST_ITERATION}/${loopCount}` : ''

    return <div className="mixup-preview" key={selectionKey}>
      <span>{mixupLabel}{iterationLabel}</span>
      <div className="mixup-options" role="group" aria-label={`${mixupLabel}${iterationLabel} option`}>
        {mixup.options.map((option, optionIndex) => <button className={selectedOptionId === option.id ? 'mixup-option selected' : 'mixup-option'} key={option.id} type="button" title={option.sequence.description || undefined} onClick={() => updateSelections((current) => ({ ...current, [selectionKey]: option.id }))}>
          {getOptionDescription(option.sequence.description, optionIndex + FIRST_ITERATION)} · {Math.round((option.weight / totalWeight) * PERCENTAGE_SCALE)}%
        </button>)}
      </div>
    </div>
  })
}
