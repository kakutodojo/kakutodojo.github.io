import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { MixupSelections } from '../playback-preview'

type MixupSelectionContextValue = {
  selections: MixupSelections
  updateSelections: (update: (current: MixupSelections) => MixupSelections) => void
}

const MixupSelectionContext = createContext<MixupSelectionContextValue | undefined>(undefined)

export function MixupSelectionProvider({ gameId, children }: { gameId: string; children: ReactNode }) {
  const [selections, setSelections] = useState<MixupSelections>({})

  useEffect(() => setSelections({}), [gameId])

  return <MixupSelectionContext.Provider value={{ selections, updateSelections: setSelections }}>{children}</MixupSelectionContext.Provider>
}

export function useMixupSelections() {
  const context = useContext(MixupSelectionContext)
  if (!context) throw new Error('useMixupSelections must be used within MixupSelectionProvider.')
  return context
}
