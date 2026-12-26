import { useLingui } from '@lingui/react'
import { Fragment, useContext, useEffect, useRef, useState } from 'react'
import { SIMULTANEOUS_INPUT_SEPARATOR } from '@/lib/eddieinput'
import { CONTROLLER_NOTATION_BUTTON_FIELDS, SPECIAL_INPUT_ACTION, START_CONTROLLER_BUTTON_ID } from '../constants'
import { ACTION_STYLE_SURFACE, getActionStyleClass } from '@/lib/action-style-class'
import { BindingStyleContext, ControllerNotationContext } from './binding-context'
import type { BindingAction, ControllerButton } from '../types'

type BindingButtonProps = {
  button: ControllerButton
  actions: BindingAction[]
  bindings: Record<string, string>
  className?: string
  onChange: (buttonId: string, action: string) => void
}

const EMPTY_BINDING_LABEL = '—'

type BindingLabelPart = { label: string; className: string }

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
  const selectedLabel = selectedAction?.compactLabel ?? selectedAction?.label ?? EMPTY_BINDING_LABEL
  const labelSeparator = selectedAction?.compactLabel === undefined ? SIMULTANEOUS_INPUT_SEPARATOR : ''
  const description = selectedLabel !== selectedAction?.selectionLabel ? selectedAction?.selectionLabel : undefined
  const remappable = button.id !== START_CONTROLLER_BUTTON_ID

  function getLabelParts(label: string, labelActions: string[], separator: string): BindingLabelPart[] {
    return label.split(separator).map((part, index) => ({
      label: part,
      className: getActionStyleClass(ACTION_STYLE_SURFACE.bindingAction, gameId, styleId, labelActions[index] ?? part),
    }))
  }

  return {
    bindingClass: remappable && selectedAction ? getActionStyleClass(ACTION_STYLE_SURFACE.bindingAction, gameId, styleId, selectedAction.key) : '',
    colorClass: color ? `controller-notation-label ${color}` : 'controller-notation-label',
    description,
    label,
    remappable,
    selectedLabel,
    ...(selectedAction?.labelActions === undefined ? {} : {
      labelParts: getLabelParts(selectedLabel, selectedAction.labelActions, labelSeparator),
      labelSeparator,
    }),
    options: actions.map((action) => ({
      className: getActionStyleClass(ACTION_STYLE_SURFACE.bindingAction, gameId, styleId, action.key),
      description: action.label !== action.selectionLabel ? action.selectionLabel : undefined,
      key: action.key,
      label: action.label,
      ...(action.labelActions === undefined ? {} : {
        labelParts: getLabelParts(action.label, action.labelActions, SIMULTANEOUS_INPUT_SEPARATOR),
      }),
    })),
  }
}

function BindingLabel({ label, parts, separator = SIMULTANEOUS_INPUT_SEPARATOR }: { label: string; parts?: BindingLabelPart[]; separator?: string }) {
  if (!parts) return label

  return <span className="binding-label-parts" aria-label={label}>
    {parts.map((part, index) => <Fragment key={index}>
      {index > 0 && separator && <span className="binding-label-separator" aria-hidden="true">{separator}</span>}
      <span className={part.className} aria-hidden="true">{part.label}</span>
    </Fragment>)}
  </span>
}

export function BindingButton({ button, actions, bindings, className = '', onChange }: BindingButtonProps) {
  const { i18n } = useLingui()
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
      <summary aria-label={i18n.t('training.bindings.bindButton', { button: presentation.label })} aria-description={presentation.description} title={presentation.description}>
        <BindingLabel label={presentation.selectedLabel} parts={presentation.labelParts} separator={presentation.labelSeparator} />
      </summary>
      <div className="binding-select-options">
        <button type="button" onClick={() => { onChange(button.id, ''); setIsOpen(false) }}>{EMPTY_BINDING_LABEL}</button>
        {presentation.options.map((option) => <button className={option.className} key={option.key} type="button" aria-description={option.description} title={option.description} onClick={() => { onChange(button.id, option.key); setIsOpen(false) }}>
          <BindingLabel label={option.label} parts={option.labelParts} />
        </button>)}
      </div>
    </details> : <select className="binding-select-disabled" aria-label={i18n.t('training.bindings.startBinding')} value={SPECIAL_INPUT_ACTION.start} disabled><option>{SPECIAL_INPUT_ACTION.start}</option></select>}
  </div>
}
