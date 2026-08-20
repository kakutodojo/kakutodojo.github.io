import { useContext, useEffect, useRef, useState } from 'react'
import { CONTROLLER_NOTATION_BUTTON_FIELDS, SPECIAL_INPUT_ACTION, START_CONTROLLER_BUTTON_ID } from '../constants'
import { ACTION_STYLE_SURFACE, getActionStyleClass } from '../../../lib/action-style-class'
import { BindingStyleContext, ControllerNotationContext } from './binding-context'
import type { BindingAction, ControllerButton } from '../types'

type BindingButtonProps = {
  button: ControllerButton
  actions: BindingAction[]
  bindings: Record<string, string>
  className?: string
  onChange: (buttonId: string, action: string) => void
}

export function getBindingButtonPresentation({ button, actions, bindings, notation, gameId, styleId }: {
  button: ControllerButton
  actions: BindingAction[]
  bindings: Record<string, string>
  notation: keyof typeof CONTROLLER_NOTATION_BUTTON_FIELDS
  gameId: string
  styleId: string
}) {
  const notationFields = CONTROLLER_NOTATION_BUTTON_FIELDS[notation]
  const label = button[notationFields.label]
  const color = button[notationFields.color]
  const selectedAction = actions.find((action) => action.key === bindings[button.id])
  const description = selectedAction?.label !== selectedAction?.selectionLabel ? selectedAction?.selectionLabel : undefined
  const remappable = button.id !== START_CONTROLLER_BUTTON_ID
  return {
    bindingClass: remappable && selectedAction ? getActionStyleClass(ACTION_STYLE_SURFACE.bindingAction, gameId, styleId, selectedAction.key) : '',
    colorClass: color ? `controller-notation-label ${color}` : 'controller-notation-label',
    description,
    label,
    pickerLabel: `Bind ${label}`,
    remappable,
    selectedLabel: selectedAction?.label ?? '—',
    options: actions.map((action) => ({
      className: getActionStyleClass(ACTION_STYLE_SURFACE.bindingAction, gameId, styleId, action.key),
      description: action.label !== action.selectionLabel ? action.selectionLabel : undefined,
      key: action.key,
      label: action.label,
    })),
  }
}

export function BindingButton({ button, actions, bindings, className = '', onChange }: BindingButtonProps) {
  const notation = useContext(ControllerNotationContext)
  const bindingStyle = useContext(BindingStyleContext)
  const presentation = getBindingButtonPresentation({ button, actions, bindings, notation, ...bindingStyle })
  const [isOpen, setIsOpen] = useState(false)
  const pickerRef = useRef<HTMLDetailsElement>(null)

  useEffect(() => {
    if (!isOpen) return undefined
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!pickerRef.current?.contains(event.target as Node)) setIsOpen(false)
    }
    document.addEventListener('pointerdown', closeOnOutsideClick)
    return () => document.removeEventListener('pointerdown', closeOnOutsideClick)
  }, [isOpen])

  return <div className={`controller-button ${className} ${presentation.bindingClass}`}>
    <span className="controller-platform-label"><span className={presentation.colorClass}>{presentation.label}</span></span>
    {presentation.remappable ? <details className="binding-select" open={isOpen} onToggle={(event) => setIsOpen(event.currentTarget.open)} ref={pickerRef}>
      <summary aria-label={presentation.pickerLabel} aria-description={presentation.description} title={presentation.description}>{presentation.selectedLabel}</summary>
      <div className="binding-select-options">
        <button type="button" onClick={() => { onChange(button.id, ''); setIsOpen(false) }}>—</button>
        {presentation.options.map((option) => <button className={option.className} key={option.key} type="button" aria-description={option.description} title={option.description} onClick={() => { onChange(button.id, option.key); setIsOpen(false) }}>{option.label}</button>)}
      </div>
    </details> : <select className="binding-select-disabled" aria-label="Start binding" value={SPECIAL_INPUT_ACTION.start} disabled><option>{SPECIAL_INPUT_ACTION.start}</option></select>}
  </div>
}
