import { Trans, useLingui } from '@lingui/react'
import { BUTTON_ACTION_LABELS } from '../option-labels'
import type { DirectionNotation } from '@/lib/eddieinput'
import { BUTTON_INPUT_ACTION, BUTTON_INPUT_ACTIONS } from '../constants'
import type { ButtonInputAction } from '../types'

type DirectionControlsProps = {
  directionNotation: DirectionNotation
  selectedDirection: string | undefined
  directionAction: ButtonInputAction
  onDirectionToggle: (direction: string) => void
  onDirectionActionChange: (action: ButtonInputAction) => void
}

export function DirectionControls({ directionNotation, selectedDirection, directionAction, onDirectionToggle, onDirectionActionChange }: DirectionControlsProps) {
  const { i18n } = useLingui()
  const actions: ButtonInputAction[] = selectedDirection === directionNotation.neutral ? [BUTTON_INPUT_ACTION.press] : [...BUTTON_INPUT_ACTIONS]

  return <div className="directional-controls">
    <strong><Trans id="training.directions.title" /></strong>
    <div className="directional-pad" aria-label={i18n.t('training.directions.inputs')}>
      {directionNotation.directions.map((direction) => <button className={selectedDirection === direction.id ? 'direction-button selected' : 'direction-button'} key={direction.id} type="button" aria-label={direction.label} aria-pressed={selectedDirection === direction.id} onClick={() => onDirectionToggle(direction.id)}>{direction.symbol}</button>)}
    </div>
    <label className="input-action-select">
      <Trans id="training.directions.action" />
      <select disabled={!selectedDirection || selectedDirection === directionNotation.neutral} value={directionAction} onChange={(event) => onDirectionActionChange(event.target.value as ButtonInputAction)}>
        {actions.map((action) => <option key={action} value={action}>{i18n.t(BUTTON_ACTION_LABELS[action])}</option>)}
      </select>
    </label>
  </div>
}
