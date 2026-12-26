import type { I18n } from '@lingui/core'
import { Trans, useLingui } from '@lingui/react'
import { CONTROLLER_BUTTONS, CONTROLLER_NOTATION_BUTTON_FIELDS, START_CONTROLLER_BUTTON_ID } from '../constants'
import { getBoundButtonId, getResetShortcutIssue } from '../game-bindings'
import type { BindingAction, ControllerNotation, InputScheme, ResetShortcutSelection } from '../types'

const RESET_ISSUES = {
  sameAsModifier: (i18n: I18n, modifier: string) => i18n.t('training.resetShortcut.sameAsModifier', { modifier }),
  boundWithoutModifier: (i18n: I18n, modifier: string) => i18n.t('training.resetShortcut.buttonInUse', { modifier }),
}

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
  const { i18n } = useLingui()
  const shortcut = scheme.resetShortcut
  if (!shortcut) return null
  const modifier = actions.find((action) => action.key === shortcut.functionModifier)
  const modifierLabel = modifier?.label ?? shortcut.functionModifier
  const modifierButtonId = getBoundButtonId(bindings, shortcut.functionModifier)
  const labelField = CONTROLLER_NOTATION_BUTTON_FIELDS[notation].label
  const issue = getResetShortcutIssue(scheme, bindings, value)

  return (
    <fieldset className="reset-shortcut">
      <legend><Trans id="training.resetShortcut.title" /></legend>
      <div className="reset-shortcut-row">
        <label className="reset-shortcut-modifier">
          <input type="checkbox" aria-label={i18n.t('training.resetShortcut.useModifier', { modifier: modifierLabel })} checked={value.useFunctionModifier} onChange={(event) => onChange({ useFunctionModifier: event.target.checked })} />
          {modifierLabel}
        </label>
        <span className="reset-shortcut-plus" aria-hidden="true">+</span>
        <select aria-label={i18n.t('training.resetShortcut.button')} value={value.buttonId} onChange={(event) => onChange({ buttonId: event.target.value })}>
          <option value="">{i18n.t('training.resetShortcut.notSet')}</option>
          {BUTTON_OPTIONS.map((button) => <option key={button.id} value={button.id} disabled={button.id === modifierButtonId}>{button[labelField]}</option>)}
        </select>
      </div>
      <p className="input-help">{i18n.t('training.resetShortcut.bindModifier', { modifier: modifierLabel })}</p>
      {issue && <p className="reset-shortcut-error" role="alert">{RESET_ISSUES[issue](i18n, modifierLabel)}</p>}
    </fieldset>
  )
}
