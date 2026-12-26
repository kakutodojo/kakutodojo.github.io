import { Link } from '@tanstack/react-router'
import type { Game } from '../types'

export const GAME_SELECTION_DESTINATION = {
  TRAINING: '/training/$gameId',
  PRACTICE: '/input/$gameId',
} as const

type GameListProps = {
  games: Game[]
  isAvailable: (game: Game) => boolean
  to: typeof GAME_SELECTION_DESTINATION[keyof typeof GAME_SELECTION_DESTINATION]
}

export function GameList({ games, isAvailable, to }: GameListProps) {
  const isPractice = to === GAME_SELECTION_DESTINATION.PRACTICE
  const orderedGames = [...games.filter((game) => isAvailable(game)), ...games.filter((game) => !isAvailable(game))]

  return <nav className="game-list" aria-label="Available games">
    {orderedGames.map((game) => isAvailable(game) ? (
      <Link key={game.id} to={to} params={{ gameId: game.id }} className="game-card">
        <span className="game-tag">Available now</span>
        <span className="choice-title">{game.name}</span>
        <span>{isPractice ? "Practice motions and button timing with a keyboard or gamepad." : game.description}</span>
        <span className="choice-action">Choose {game.shortName} →</span>
      </Link>
    ) : (
      <span key={game.id} className="game-card game-card-disabled">
        <span className="game-tag">Coming soon</span>
        <span className="choice-title">{game.name}</span>
        {!isPractice && <span>{game.description}</span>}
      </span>
    ))}
  </nav>
}
