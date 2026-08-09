import { createFileRoute, Outlet } from '@tanstack/react-router'
import { GameRouteProvider } from '../../features/training/components/game-route-context'
import { GameStylesheet } from '../../features/training/components/game-stylesheet'
import { GAME_DATA_KIND } from '../../features/training/constants'
import { isGameEnabled, loadCharacters, loadGame } from '../../features/training/game-data'
import { useGameTrainingState, type GameTrainingState } from '../../features/training/use-game-training-state'
import { usePageTitle } from '../../lib/use-page-title'

function GameLayout() {
  const { game, characters } = Route.useLoaderData()
  const state = useGameTrainingState(game, characters)

  if (!game) return <UnavailableGamePage title="Game not found">This game is not available.</UnavailableGamePage>
  if (!isGameEnabled(game)) return <UnavailableGamePage title={`${game.shortName} unavailable`}>This game is not available.</UnavailableGamePage>
  if (!isResolvedState(state)) {
    return <UnavailableGamePage title={`${game.shortName} unavailable`}>{state?.missing === GAME_DATA_KIND.scheme ? `No input scheme data is available for ${game.name}.` : `No character data is available for ${game.name}.`}</UnavailableGamePage>
  }

  return <><GameStylesheet gameId={game.id} /><GameRouteProvider game={game} state={state}><Outlet /></GameRouteProvider></>
}

function UnavailableGamePage({ title, children }: { title: string; children: string }) {
  usePageTitle(title)
  return <main className="dojo">{children}</main>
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
