import { useEffect, useMemo, useRef, useState } from 'react'
import { getInputHistoryEntries, InputHistory, type InputHistoryProps } from './input-history'
import { CollapsiblePanel } from './collapsible-panel'

export function CollapsibleInputHistory(props: InputHistoryProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const [isNearViewport, setIsNearViewport] = useState(false)
  const hasInputError = useMemo(() => {
    if (!props.source && !props.segments?.some((segment) => segment.source)) return false
    try {
      getInputHistoryEntries(props.source, props.segments, props.scheme, props.macros)
      return false
    } catch {
      return true
    }
  }, [props.macros, props.scheme, props.segments, props.source])

  useEffect(() => {
    const root = rootRef.current
    if (!root) return undefined
    if (!('IntersectionObserver' in window)) {
      setIsNearViewport(true)
      return undefined
    }

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return
      setIsNearViewport(true)
      observer.disconnect()
    }, { rootMargin: '320px 0px' })
    observer.observe(root)
    return () => observer.disconnect()
  }, [])

  return <div ref={rootRef}>
    <CollapsiblePanel className={`collapsible-input-history${hasInputError ? ' input-history-invalid' : ''}`} summary="Input history">
      {(isOpen) => isOpen && isNearViewport && <InputHistory {...props} showHeading={false} />}
    </CollapsiblePanel>
  </div>
}
