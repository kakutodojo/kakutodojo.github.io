import { BackLink, PageNavigation } from '@/components/page-navigation'
import type { Game } from '../types'
import { SettingsLink } from './settings-link'

type TrainingHeaderProps = {
  game: Game
  settingsOnly: boolean
}

export function TrainingHeader({ game, settingsOnly }: TrainingHeaderProps) {
  return (
    <>
      <PageNavigation>
        {settingsOnly
          ? <BackLink to="/training/$gameId" params={{ gameId: game.id }}>Back to training</BackLink>
          : <BackLink to="/training">Change game</BackLink>}
        <div className="training-header-actions">
          {!settingsOnly && <SettingsLink gameId={game.id} label="Game settings" />}
          <a className="eddienput-link" href="https://github.com/nirgoren/Eddienput" target="_blank" rel="noreferrer">Eddienput ↗</a>
        </div>
      </PageNavigation>
      <header className="training-header">
        <p className="eyebrow">{game.name}</p>
        <h1>{settingsOnly ? 'Game settings' : 'Eddienput generator'}</h1>
        <p className="message">{settingsOnly ? 'Configure the game and controller bindings.' : 'Choose a character and starting side to prepare a practice input.'}</p>
      </header>
    </>
  )
}
