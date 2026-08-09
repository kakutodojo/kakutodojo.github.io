import type { ChangeEvent } from 'react'
import { useAutoResizeTextarea } from '../use-auto-resize-textarea'

export function AutoResizeTextarea({ value, onChange, onBlur, onFocus, className = 'sequence-input', ariaLabel, placeholder, wrap = 'soft' }: {
  value: string
  onChange: (event: ChangeEvent<HTMLTextAreaElement>) => void
  onBlur?: () => void
  onFocus?: () => void
  className?: string
  ariaLabel?: string
  placeholder?: string
  wrap?: 'soft' | 'off'
}) {
  const textareaRef = useAutoResizeTextarea(value)

  return (
    <textarea
      ref={textareaRef}
      aria-label={ariaLabel}
      className={className}
      rows={1}
      wrap={wrap}
      placeholder={placeholder}
      spellCheck="false"
      value={value}
      onChange={onChange}
      onBlur={onBlur}
      onFocus={onFocus}
    />
  )
}
