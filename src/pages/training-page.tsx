import { Link } from '@tanstack/react-router'
import { GAME_STATE } from '../features/training/constants'
import { usePageTitle } from '../lib/use-page-title'
import type { GameState } from '../features/training/types'

export type TrainingGame = {
  id: string
  state?: GameState
  name: string
  shortName: string
  description: string
}

type TrainingPageProps = {
  games: TrainingGame[]
}

function isGameEnabled(game: TrainingGame) {
  return game.state === undefined || game.state === GAME_STATE.enabled
}

export function TrainingPage({ games }: TrainingPageProps) {
  usePageTitle('Training setup')
  const orderedGames = [...games.filter((game) => isGameEnabled(game)), ...games.filter((game) => !isGameEnabled(game))]

  return (
    <main className="dojo">
      <p className="eyebrow">Training setup</p>
      <h1>Select your game</h1>
      <p className="message">Choose a game to load its characters, inputs, and training options.</p>
      <nav className="game-list" aria-label="Available games">
        {orderedGames.map((game) => isGameEnabled(game) ? (
          <Link key={game.id} to="/training/$gameId" params={{ gameId: game.id }} className="game-card">
            <span className="game-tag">Available now</span>
            <span className="choice-title">{game.name}</span>
            <span>{game.description}</span>
            <span className="choice-action">Choose {game.shortName} →</span>
          </Link>
        ) : (
          <span key={game.id} className="game-card game-card-disabled" aria-disabled="true">
            <span className="game-tag">Coming soon</span>
            <span className="choice-title">{game.name}</span>
            <span>{game.description}</span>
            <span className="choice-action">Unavailable</span>
          </span>
        ))}
      </nav>
      <Link to="/" className="back-link">← Back to the dojo</Link>
    </main>
  )
}
