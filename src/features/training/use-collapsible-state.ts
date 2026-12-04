import { useCallback, useState } from 'react'

type CollapsibleState = {
  isOpen: boolean
  hasBeenOpened: boolean
}

export function useCollapsibleState(defaultOpen = true) {
  const [state, setState] = useState<CollapsibleState>(() => ({ isOpen: defaultOpen, hasBeenOpened: defaultOpen }))

  const toggle = useCallback(() => setState((current) => {
    const nextIsOpen = !current.isOpen
    return { isOpen: nextIsOpen, hasBeenOpened: current.hasBeenOpened || nextIsOpen }
  }), [])

  return { isOpen: state.isOpen, hasBeenOpened: state.hasBeenOpened, toggle }
}
