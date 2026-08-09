import { createContext, useContext, type ReactNode } from 'react'
import type { Game } from '../types'
import type { GameTrainingState } from '../use-game-training-state'

type GameRouteContextValue = {
  game: Game
  state: GameTrainingState
}

const GameRouteContext = createContext<GameRouteContextValue | undefined>(undefined)

export function GameRouteProvider({ game, state, children }: GameRouteContextValue & { children: ReactNode }) {
  return <GameRouteContext.Provider value={{ game, state }}>{children}</GameRouteContext.Provider>
}

export function useGameRoute() {
  const context = useContext(GameRouteContext)
  if (!context) throw new Error('useGameRoute must be used within the game route layout.')
  return context
}
