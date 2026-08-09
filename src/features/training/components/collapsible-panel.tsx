import { useState, type ReactNode } from 'react'

type CollapsiblePanelProps = {
  className: string
  summary: ReactNode
  children: ReactNode | ((isOpen: boolean) => ReactNode)
  defaultOpen?: boolean
  onOpenChange?: (isOpen: boolean) => void
}

export function CollapsiblePanel({ className, summary, children, defaultOpen = true, onOpenChange }: CollapsiblePanelProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen)

  return <details className={`collapsible-panel ${className}`} open={isOpen} onToggle={(event) => {
    const nextIsOpen = event.currentTarget.open
    setIsOpen(nextIsOpen)
    onOpenChange?.(nextIsOpen)
  }}>
    <summary className="collapsible-summary">{summary}</summary>
    {typeof children === 'function' ? children(isOpen) : children}
  </details>
}
