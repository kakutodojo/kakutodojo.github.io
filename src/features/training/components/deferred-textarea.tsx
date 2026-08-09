import { useEffect, useState } from 'react'
import { AutoResizeTextarea } from './auto-resize-textarea'

const DEFERRED_TEXTAREA_DELAY_MS = 500

export function DeferredTextarea({ value, onValueChange, className, ariaLabel, placeholder, wrap = 'soft' }: {
  value: string
  onValueChange: (value: string) => void
  className: string
  ariaLabel: string
  placeholder?: string
  wrap?: 'soft' | 'off'
}) {
  const [draft, setDraft] = useState(value)
  useEffect(() => { setDraft(value) }, [value])
  useEffect(() => {
    if (draft === value) return undefined
    const timeout = window.setTimeout(() => onValueChange(draft), DEFERRED_TEXTAREA_DELAY_MS)
    return () => window.clearTimeout(timeout)
  }, [draft, onValueChange, value])
  return <AutoResizeTextarea ariaLabel={ariaLabel} className={className} placeholder={placeholder} value={draft} wrap={wrap} onChange={(event) => setDraft(event.target.value)} onBlur={() => { if (draft !== value) onValueChange(draft) }} />
}
