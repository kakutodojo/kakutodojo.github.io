import { createContext, useContext, useMemo, type ReactNode } from 'react'
import type { InputHistoryOrder, InputScheme, PlayerSide } from '../types'

type TrainingInputContextValue = {
  gameId: string
  scheme: InputScheme
  macros: Record<string, string>
  side: PlayerSide
  inputHistoryOrder: InputHistoryOrder
  defaultPressLength: number
  fps: number
}

const TrainingInputContext = createContext<TrainingInputContextValue | undefined>(undefined)

export function TrainingInputProvider({ gameId, scheme, macros, side, inputHistoryOrder, defaultPressLength, fps, children }: TrainingInputContextValue & { children: ReactNode }) {
  const value = useMemo(() => ({ gameId, scheme, macros, side, inputHistoryOrder, defaultPressLength, fps }), [defaultPressLength, fps, gameId, inputHistoryOrder, macros, scheme, side])
  return <TrainingInputContext.Provider value={value}>{children}</TrainingInputContext.Provider>
}

export function useTrainingInput() {
  const context = useContext(TrainingInputContext)
  if (!context) throw new Error('useTrainingInput must be used within TrainingInputProvider.')
  return context
}
