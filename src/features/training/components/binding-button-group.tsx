import type { ReactNode } from 'react'

const BINDING_BUTTON_GROUP = {
  actions: 'actions',
  center: 'center',
  direction: 'direction',
  other: 'other',
  primary: 'primary',
  shoulders: 'shoulders',
} as const

type BindingButtonGroupProps = {
  children: ReactNode
  group: keyof typeof BINDING_BUTTON_GROUP
}

export function BindingButtonGroup({ children, group }: BindingButtonGroupProps) {
  return <div className={`binding-button-group binding-button-group-${BINDING_BUTTON_GROUP[group]}`}>{children}</div>
}
