import { Trans, useLingui } from '@lingui/react'
import { useLocale } from '@/i18n/use-locale'
import { Link } from '@tanstack/react-router'
import { localizeGame } from '../localize-game'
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
  const { i18n } = useLingui()
  const isPractice = to === GAME_SELECTION_DESTINATION.PRACTICE
  const locale = useLocale()
  const localizedGames = games.map((game) => localizeGame(game, locale))
  const orderedGames = [...localizedGames.filter((game) => isAvailable(game)), ...localizedGames.filter((game) => !isAvailable(game))]

  return <nav className="game-list" aria-label={i18n.t('training.games.title')}>
    {orderedGames.map((game) => isAvailable(game) ? (
      <Link key={game.id} to={to} params={{ gameId: game.id }} className="game-card">
        <span className="game-tag"><Trans id="training.games.availableNow" /></span>
        <span className="choice-title">{game.name}</span>
        <span>{isPractice ? i18n.t('training.games.inputPracticeHelp') : game.description}</span>
        <span className="choice-action">{i18n.t('training.games.choose', { game: game.shortName })} →</span>
      </Link>
    ) : (
      <span key={game.id} className="game-card game-card-disabled">
        <span className="game-tag"><Trans id="training.games.comingSoon" /></span>
        <span className="choice-title">{game.name}</span>
        {!isPractice && <span>{game.description}</span>}
      </span>
    ))}
  </nav>
}
