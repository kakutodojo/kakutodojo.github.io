import { Trans, useLingui } from '@lingui/react'
import { createFileRoute, Outlet } from '@tanstack/react-router'
import { GameRouteProvider } from '@/features/training/components/game-route-context'
import { GameStylesheet } from '@/features/training/components/game-stylesheet'
import { UnavailableGamePage } from '@/features/training/components/unavailable-game-page'
import { GAME_DATA_KIND } from '@/features/training/constants'
import { isGameEnabled, loadCharacters, loadGame } from '@/features/training/game-data'
import { useGameTrainingState, type GameTrainingState } from '@/features/training/use-game-training-state'
import { useLocalizedCharacters, useLocalizedGame } from '@/features/training/use-localized-game'

function GameLayout() {
  const { game: loadedGame, characters: loadedCharacters } = Route.useLoaderData()
  const game = useLocalizedGame(loadedGame)
  const characters = useLocalizedCharacters(loadedCharacters)
  const { i18n } = useLingui()
  const state = useGameTrainingState(game, characters)

  if (!game) return <UnavailableGamePage backTo="/training" title={i18n.t('common.gameNotFound')}><Trans id="common.gameUnavailable" /></UnavailableGamePage>
  if (!isGameEnabled(game)) return <UnavailableGamePage backTo="/training" title={i18n.t('common.namedGameUnavailable', { game: game.shortName })}><Trans id="common.gameUnavailable" /></UnavailableGamePage>
  if (!isResolvedState(state)) {
    return <UnavailableGamePage backTo="/training" title={i18n.t('common.namedGameUnavailable', { game: game.shortName })}>{state?.missing === GAME_DATA_KIND.scheme ? i18n.t('common.noSchemeData', { game: game.name }) : i18n.t('common.noCharacterData', { game: game.name })}</UnavailableGamePage>
  }

  return <><GameStylesheet gameId={game.id} /><GameRouteProvider game={game} state={state}><Outlet /></GameRouteProvider></>
}

export const Route = createFileRoute('/training/$gameId')({
  loader: async ({ params }) => {
    const game = await loadGame(params.gameId)
    return { game, characters: game ? await loadCharacters(game) : [] }
  },
  component: GameLayout,
})

function isResolvedState(state: ReturnType<typeof useGameTrainingState>): state is GameTrainingState {
  return Boolean(state && !('missing' in state))
}
