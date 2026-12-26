import { createFileRoute } from '@tanstack/react-router'
import { GAME_SELECTION_DESTINATION } from '@/features/training/components/game-list'
import { hasInputPractice, loadGames } from '@/features/training/game-data'
import { GameSelectionPage } from '@/pages/game-selection-page'

export const Route = createFileRoute('/input/')({
  loader: loadGames,
  component: InputTrainerRoute,
})

function InputTrainerRoute() {
  return <GameSelectionPage
    title="Input practice"
    message="Choose a game to drill its motions and buttons with a keyboard or gamepad."
    games={Route.useLoaderData()}
    isAvailable={hasInputPractice}
    to={GAME_SELECTION_DESTINATION.PRACTICE}
  />
}
