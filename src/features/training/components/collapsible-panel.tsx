import { useId, type ReactNode } from 'react'
import { useCollapsibleState } from '../use-collapsible-state'

type CollapsiblePanelProps = {
  className: string
  summary: ReactNode
  children: ReactNode | ((isOpen: boolean) => ReactNode)
  defaultOpen?: boolean
  onOpenChange?: (isOpen: boolean) => void
}

export function CollapsiblePanel({ className, summary, children, defaultOpen = true, onOpenChange }: CollapsiblePanelProps) {
  const { isOpen, hasBeenOpened, toggle } = useCollapsibleState(defaultOpen)
  const contentId = useId()

  const handleToggle = () => {
    const nextIsOpen = !isOpen
    toggle()
    onOpenChange?.(nextIsOpen)
  }

  const content = typeof children === 'function' ? children(isOpen) : children

  return <div className={`collapsible-panel ${className}${isOpen ? '' : ' is-collapsed'}`}>
    <button className="collapsible-summary" type="button" aria-expanded={isOpen} aria-controls={contentId} onClick={handleToggle}>{summary}</button>
    <div id={contentId} className="collapsible-content" hidden={!isOpen}>{hasBeenOpened ? content : null}</div>
  </div>
}
