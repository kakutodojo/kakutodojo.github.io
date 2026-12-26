import type { ReactNode } from 'react'

const BINDING_OPTION_CLASS = 'binding-layout-option'
const SELECTED_BINDING_OPTION_CLASS = `${BINDING_OPTION_CLASS} selected`

type ToggleGroupProps<TOption extends string> = {
  label: string
  options: readonly { id: TOption; label: ReactNode; disabled?: boolean }[]
  selected: TOption
  onChange: (option: TOption) => void
}

export function ToggleGroup<TOption extends string>({ label, options, selected, onChange }: ToggleGroupProps<TOption>) {
  return <div className="binding-layout-toggle" role="group" aria-label={label}>
    {options.map((option) => <button
      key={option.id}
      type="button"
      className={option.id === selected ? SELECTED_BINDING_OPTION_CLASS : BINDING_OPTION_CLASS}
      aria-pressed={option.id === selected}
      disabled={option.disabled}
      onClick={() => onChange(option.id)}
    >{option.label}</button>)}
  </div>
}
