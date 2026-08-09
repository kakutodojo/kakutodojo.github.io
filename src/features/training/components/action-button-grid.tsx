import { getControllerActionRows } from '../input-actions'
import { BUTTON_INPUT_ACTION_LABELS, BUTTON_INPUT_ACTIONS } from '../constants'
import type { ButtonInputAction } from '../types'

type ActionButtonGridProps = {
  actions: string[]
  actionRows?: string[][]
  actionClassPrefix: string
  buttonActions: Partial<Record<string, ButtonInputAction>>
  onActionChange: (button: string, action: ButtonInputAction | '') => void
}

export function ActionButtonGrid({ actions, actionRows, actionClassPrefix, buttonActions, onActionChange }: ActionButtonGridProps) {
  return <div className="controller-buttons" aria-label="Available controller buttons">
    <strong>Buttons</strong>
    {getControllerActionRows(actions, actionRows).map((row, rowIndex) => <div className="controller-button-row" key={rowIndex}>
      {row.map((button) => <div className={`input-action-button ${actionClassPrefix}-${button.toLowerCase()}`} key={button}>
        <span>{button}</span>
        <select aria-label={`${button} action`} value={buttonActions[button] ?? ''} onChange={(event) => onActionChange(button, event.target.value as ButtonInputAction | '')}>
          <option value="">—</option>{BUTTON_INPUT_ACTIONS.map((action) => <option key={action} value={action}>{BUTTON_INPUT_ACTION_LABELS[action]}</option>)}
        </select>
      </div>)}
    </div>)}
  </div>
}
