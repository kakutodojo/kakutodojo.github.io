import { CONTROLLER_BUTTONS, CONTROLLER_NOTATION_BUTTON_FIELDS, START_CONTROLLER_BUTTON_ID } from '../constants'
import { getBoundButtonId, getResetShortcutIssue, RESET_SHORTCUT_ISSUE, type ResetShortcutIssue } from '../game-bindings'
import type { BindingAction, ControllerNotation, InputScheme, ResetShortcutSelection } from '../types'

const RESET_SHORTCUT_ISSUE_MESSAGES = {
  [RESET_SHORTCUT_ISSUE.sameAsModifier]: (modifierLabel: string) => `Reset button must be different from ${modifierLabel}.`,
  [RESET_SHORTCUT_ISSUE.boundWithoutModifier]: (modifierLabel: string) => `Without ${modifierLabel}, the reset button must not be bound to another action.`,
} as const satisfies Record<ResetShortcutIssue, (modifierLabel: string) => string>

const BUTTON_OPTIONS = CONTROLLER_BUTTONS.filter((button) => button.id !== START_CONTROLLER_BUTTON_ID)

type ResetShortcutSettingsProps = {
  scheme: InputScheme
  actions: BindingAction[]
  notation: ControllerNotation
  bindings: Record<string, string>
  value: ResetShortcutSelection
  onChange: (update: Partial<ResetShortcutSelection>) => void
}

export function ResetShortcutSettings({ scheme, actions, notation, bindings, value, onChange }: ResetShortcutSettingsProps) {
  const shortcut = scheme.resetShortcut
  if (!shortcut) return null
  const modifier = actions.find((action) => action.key === shortcut.functionModifier)
  const modifierLabel = modifier?.label ?? shortcut.functionModifier
  const modifierButtonId = getBoundButtonId(bindings, shortcut.functionModifier)
  const labelField = CONTROLLER_NOTATION_BUTTON_FIELDS[notation].label
  const issue = getResetShortcutIssue(scheme, bindings, value)

  return (
    <fieldset className="reset-shortcut">
      <legend>Reset shortcut</legend>
      <div className="reset-shortcut-row">
        <label className="reset-shortcut-modifier">
          <input type="checkbox" aria-label="Use FN modifier" checked={value.useFunctionModifier} onChange={(event) => onChange({ useFunctionModifier: event.target.checked })} />
          {modifierLabel}
        </label>
        <span className="reset-shortcut-plus" aria-hidden="true">+</span>
        <select aria-label="Reset shortcut button" value={value.buttonId} onChange={(event) => onChange({ buttonId: event.target.value })}>
          <option value="">Not set</option>
          {BUTTON_OPTIONS.map((button) => <option key={button.id} value={button.id} disabled={button.id === modifierButtonId}>{button[labelField]}</option>)}
        </select>
      </div>
      <p className="input-help">Bind {modifierLabel} in the layout above. The selected button can be unbound.</p>
      {issue && <p className="reset-shortcut-error" role="alert">{RESET_SHORTCUT_ISSUE_MESSAGES[issue](modifierLabel)}</p>}
    </fieldset>
  )
}
