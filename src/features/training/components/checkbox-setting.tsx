import type { ReactNode } from 'react'

type CheckboxSettingProps = {
  checked: boolean
  children: ReactNode
  className?: string
  onChange: (checked: boolean) => void
}

export function CheckboxSetting({ checked, children, className = '', onChange }: CheckboxSettingProps) {
  return <label className={`checkbox-setting ${className}`.trim()}>
    <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
    {children}
  </label>
}
