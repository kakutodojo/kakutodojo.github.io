import { BUTTON_INPUT_ACTION_LABELS, BUTTON_INPUT_ACTIONS } from '../constants'
import type { ButtonInputAction } from '../types'
import { ACTION_STYLE_SURFACE, getActionControllerStyleClass, getActionStyleClass } from '../../../lib/action-style-class'

type ActionButtonGridProps = {
  actions: string[]
  gameId: string
  styleId: string
  actionLabels: Record<string, string>
  buttonActions: Partial<Record<string, ButtonInputAction>>
  onActionChange: (button: string, action: ButtonInputAction | '') => void
}

function ActionButton({ button, label, gameId, styleId, buttonAction, onActionChange }: {
  button: string
  label: string
  gameId: string
  styleId: string
  buttonAction?: ButtonInputAction
  onActionChange: (button: string, action: ButtonInputAction | '') => void
}) {
  return <div className={`input-action-button ${getActionStyleClass(ACTION_STYLE_SURFACE.action, gameId, styleId, button)}`}>
    <span>{label}</span>
    <select aria-label={`${label} action`} value={buttonAction ?? ''} onChange={(event) => onActionChange(button, event.target.value as ButtonInputAction | '')}>
      <option value="">—</option>{BUTTON_INPUT_ACTIONS.map((action) => <option key={action} value={action}>{BUTTON_INPUT_ACTION_LABELS[action]}</option>)}
    </select>
  </div>
}

export function ActionButtonGrid({ actions, gameId, styleId, actionLabels, buttonActions, onActionChange }: ActionButtonGridProps) {
  return <div className={`controller-buttons ${getActionControllerStyleClass(gameId, styleId)}`} aria-label="Available controller buttons">
    <strong>Buttons</strong>
    <div className="controller-button-grid">
      {actions.map((action) => <ActionButton button={action} label={actionLabels[action] ?? action} gameId={gameId} styleId={styleId} buttonAction={buttonActions[action]} onActionChange={onActionChange} key={action} />)}
    </div>
  </div>
}
