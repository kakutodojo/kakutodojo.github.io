import { Trans, useLingui } from '@lingui/react'
import { createFileRoute, Outlet } from '@tanstack/react-router'
import { useLocalGamepad } from '@/features/controller/use-session-controllers'
import { InputTrainerProvider } from '@/features/input-trainer/components/input-trainer-context'
import { parseDrillSearch } from '@/features/input-trainer/drill-options'
import { useImmediateSearch } from '@/features/input-trainer/use-immediate-search'
import { useInputTrainerState, type GameData } from '@/features/input-trainer/use-input-trainer-state'
import { GameStylesheet } from '@/features/training/components/game-stylesheet'
import { UnavailableGamePage } from '@/features/training/components/unavailable-game-page'
import { hasInputPractice, loadCharacters, loadGame } from '@/features/training/game-data'
import { useLocalizedCharacters, useLocalizedGame } from '@/features/training/use-localized-game'

const INPUT_GAMES_PATH = '/input'

function InputGameLayout() {
  const { game: loadedGame, characters: loadedCharacters } = Route.useLoaderData()
  const game = useLocalizedGame(loadedGame)
  const characters = useLocalizedCharacters(loadedCharacters)
  const { i18n } = useLingui()

  if (!loadedGame || !game) return <UnavailableGamePage backTo={INPUT_GAMES_PATH} title={i18n.t('common.gameNotFound')}><Trans id="common.gameUnavailable" /></UnavailableGamePage>
  if (!hasInputPractice(loadedGame) || !hasInputPractice(game)) return <UnavailableGamePage backTo={INPUT_GAMES_PATH} title={i18n.t('common.namedGameUnavailable', { game: game.shortName })}>{i18n.t('gameSelection.noInputPractice', { game: game.shortName })}</UnavailableGamePage>
  return <InputTrainerRoute key={game.id} shown={{ game, characters }} loaded={{ game: loadedGame, characters: loadedCharacters }} />
}

function InputTrainerRoute({ shown, loaded }: { shown: GameData; loaded: GameData }) {
  const { game } = shown
  const { i18n } = useLingui()
  const { search, updateSearch } = useImmediateSearch(Route.useSearch({ structuralSharing: true }))
  const state = useInputTrainerState(shown, loaded, search)
  const gamepadAssignments = useLocalGamepad()

  if (!state) return <UnavailableGamePage backTo={INPUT_GAMES_PATH} title={i18n.t('common.namedGameUnavailable', { game: game.shortName })}>{i18n.t('common.noSchemeData', { game: game.name })}</UnavailableGamePage>
  return <><GameStylesheet gameId={game.id} /><InputTrainerProvider value={{ ...state, updateSearch, gamepadAssignments }}><Outlet /></InputTrainerProvider></>
}

export const Route = createFileRoute('/input/$gameId')({
  validateSearch: parseDrillSearch,
  loader: async ({ params }) => {
    const game = await loadGame(params.gameId)
    return { game, characters: game && hasInputPractice(game) ? await loadCharacters(game) : [] }
  },
  component: InputGameLayout,
})
