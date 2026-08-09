import { useContext, useEffect, useRef, useState } from 'react'
import { CONTROLLER_NOTATION_BUTTON_FIELDS, SPECIAL_INPUT_ACTION, START_CONTROLLER_BUTTON_ID } from '../constants'
import { BindingStyleContext, ControllerNotationContext } from './binding-context'
import type { BindingAction, ControllerButton } from '../types'

type BindingButtonProps = {
  button: ControllerButton
  actions: BindingAction[]
  bindings: Record<string, string>
  className?: string
  onChange: (buttonId: string, action: string) => void
}

export function BindingButton({ button, actions, bindings, className = '', onChange }: BindingButtonProps) {
  const notation = useContext(ControllerNotationContext)
  const bindingStylePrefix = useContext(BindingStyleContext)
  const notationFields = CONTROLLER_NOTATION_BUTTON_FIELDS[notation]
  const label = button[notationFields.label]
  const color = button[notationFields.color]
  const selectedAction = actions.find((action) => action.key === bindings[button.id])
  const [isOpen, setIsOpen] = useState(false)
  const pickerRef = useRef<HTMLDetailsElement>(null)
  const remappable = button.id !== START_CONTROLLER_BUTTON_ID
  const bindingClass = remappable && selectedAction ? `binding-action-${bindingStylePrefix}-${selectedAction.key.toLowerCase()}` : ''

  useEffect(() => {
    if (!isOpen) return undefined
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!pickerRef.current?.contains(event.target as Node)) setIsOpen(false)
    }
    document.addEventListener('pointerdown', closeOnOutsideClick)
    return () => document.removeEventListener('pointerdown', closeOnOutsideClick)
  }, [isOpen])

  return <div className={`controller-button ${className} ${bindingClass}`}>
    <span className="controller-platform-label"><span className={color ? `controller-notation-label ${color}` : 'controller-notation-label'}>{label}</span></span>
    {remappable ? <details className="binding-select" open={isOpen} onToggle={(event) => setIsOpen(event.currentTarget.open)} ref={pickerRef}>
      <summary aria-label={`Bind ${label}`}>{selectedAction?.label ?? '—'}</summary>
      <div className="binding-select-options">
        <button type="button" onClick={() => { onChange(button.id, ''); setIsOpen(false) }}>—</button>
        {actions.map((action) => <button key={action.key} type="button" onClick={() => { onChange(button.id, action.key); setIsOpen(false) }}>{action.selectionLabel}</button>)}
      </div>
    </details> : <select className="binding-select-disabled" aria-label="Start binding" value={SPECIAL_INPUT_ACTION.start} disabled><option>{SPECIAL_INPUT_ACTION.start}</option></select>}
  </div>
}
