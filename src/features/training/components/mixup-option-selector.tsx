import { useLingui } from '@lingui/react'
import { DEFAULT_PLAYBACK_LOOP_COUNT, FIRST_PLAYBACK_ITEM_NUMBER, PLAYBACK_ITERATION_SEPARATOR, PREVIEW_LABEL_SEPARATOR } from '../constants'
import { useId } from 'react'
import { getMixupSelectionKey, getMixupTotalWeight, getOptionDescription, getOptionPercentage, getSelectedOption } from '../playback-preview'
import type { MixupBlock } from '../types'
import { useMixupSelections } from './mixup-selection-context'

const MAX_INLINE_OPTIONS = 8

type MixupOptionSelectorProps = {
  sectionId: number
  loopCount: number
  mixup: MixupBlock
  sectionNumber: number
  mixupNumber: number
  showSectionNumber: boolean
}

export function MixupOptionSelector({ sectionId, loopCount, mixup, sectionNumber, mixupNumber, showSectionNumber }: MixupOptionSelectorProps) {
  const { i18n } = useLingui()
  const { selections, updateSelections } = useMixupSelections()
  const selectorId = useId()
  const totalWeight = getMixupTotalWeight(mixup)
  const mixupLabel = `${showSectionNumber ? `${i18n.t('training.section.numbered', { number: sectionNumber })}${PREVIEW_LABEL_SEPARATOR}` : ''}${i18n.t('training.mixup.numbered', { number: mixupNumber })}`

  const defaultOption = mixup.options[0]
  if (!defaultOption) return null

  return Array.from({ length: loopCount }, (_, iterationIndex) => {
    const selectionKey = getMixupSelectionKey(sectionId, mixup.id, iterationIndex)
    const selectedOption = getSelectedOption(sectionId, mixup, selections, iterationIndex)
    const iteration = `${iterationIndex + FIRST_PLAYBACK_ITEM_NUMBER}${PLAYBACK_ITERATION_SEPARATOR}${loopCount}`
    const iterationLabel = loopCount > DEFAULT_PLAYBACK_LOOP_COUNT ? `${PREVIEW_LABEL_SEPARATOR}${i18n.t('training.section.iteration', { iteration })}` : ''
    const labelId = `${selectorId}-${iterationIndex}`
    const selectOption = (optionId: number) => updateSelections((current) => ({ ...current, [selectionKey]: optionId }))
    const getOptionLabel = (description: string, optionIndex: number, weight: number) => `${getOptionDescription(description, optionIndex + FIRST_PLAYBACK_ITEM_NUMBER, i18n)}${PREVIEW_LABEL_SEPARATOR}${getOptionPercentage(weight, totalWeight)}%`

    return <div className="mixup-preview" key={selectionKey}>
      <span id={labelId}>{mixupLabel}{iterationLabel}</span>
      {mixup.description && <span className="mixup-selection-description">{mixup.description}</span>}
      {mixup.options.length > MAX_INLINE_OPTIONS
        ? <div className="mixup-select-control">
            <select aria-labelledby={labelId} value={selectedOption.id} onChange={(event) => selectOption(Number(event.target.value))}>
              {mixup.options.map((option, optionIndex) => <option key={option.id} value={option.id}>
                {getOptionLabel(option.sequence.description, optionIndex, option.weight)}
              </option>)}
            </select>
            <span className="mixup-selection-description">{getOptionDescription(selectedOption.sequence.description, mixup.options.indexOf(selectedOption) + FIRST_PLAYBACK_ITEM_NUMBER, i18n)}</span>
          </div>
        : <div className="mixup-options" role="group" aria-labelledby={labelId}>
            {mixup.options.map((option, optionIndex) => <button className={selectedOption.id === option.id ? 'mixup-option selected' : 'mixup-option'} key={option.id} type="button" aria-pressed={selectedOption.id === option.id} onClick={() => selectOption(option.id)}>
              {getOptionLabel(option.sequence.description, optionIndex, option.weight)}
            </button>)}
          </div>}
    </div>
  })
}
