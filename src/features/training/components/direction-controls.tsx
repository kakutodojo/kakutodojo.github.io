import type { DirectionNotation } from '../../../lib/eddieinput'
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
  const actions: ButtonInputAction[] = selectedDirection === directionNotation.neutral ? [BUTTON_INPUT_ACTION.press] : [...BUTTON_INPUT_ACTIONS]

  return <div className="directional-controls">
    <strong>Direction</strong>
    <div className="directional-pad" aria-label="Directional inputs">
      {directionNotation.directions.map((direction) => <button className={selectedDirection === direction.id ? 'direction-button selected' : 'direction-button'} key={direction.id} type="button" aria-label={direction.label} aria-pressed={selectedDirection === direction.id} onClick={() => onDirectionToggle(direction.id)}>{direction.symbol}</button>)}
    </div>
    <label className="input-action-select">
      Direction action
      <select disabled={!selectedDirection || selectedDirection === directionNotation.neutral} value={directionAction} onChange={(event) => onDirectionActionChange(event.target.value as ButtonInputAction)}>
        {actions.map((action) => <option key={action} value={action}>{action}</option>)}
      </select>
    </label>
  </div>
}
