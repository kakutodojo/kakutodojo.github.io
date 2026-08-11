import { Link } from '@tanstack/react-router'
import type { Game } from '../types'

type TrainingHeaderProps = {
  game: Game
  settingsOnly: boolean
}

export function TrainingHeader({ game, settingsOnly }: TrainingHeaderProps) {
  return (
    <header className="training-header">
      <Link to={settingsOnly ? '/training/$gameId' : '/training'} params={settingsOnly ? { gameId: game.id } : undefined} className="back-link">
        {settingsOnly ? '← Back to training' : '← Change game'}
      </Link>
      <div className="training-header-actions">
        {!settingsOnly && (
          <Link className="game-settings-link" to="/training/$gameId/settings" params={{ gameId: game.id }} aria-label="Game settings" title="Game settings">
            <span aria-hidden="true">⚙</span>
            <span className="game-settings-label">Settings</span>
          </Link>
        )}
        <a className="eddienput-link" href="https://github.com/nirgoren/Eddienput" target="_blank" rel="noreferrer">Eddienput ↗</a>
      </div>
      <p className="eyebrow">{game.name}</p>
      <h1>{settingsOnly ? 'Game settings' : 'Eddienput generator'}</h1>
      <p className="message">{settingsOnly ? 'Configure the game and controller bindings.' : 'Choose a character and starting side to prepare a practice input.'}</p>
    </header>
  )
}
