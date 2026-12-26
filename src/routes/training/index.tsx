import { createFileRoute } from '@tanstack/react-router'
import { GAME_SELECTION_DESTINATION } from '@/features/training/components/game-list'
import { GameSelectionPage } from '@/pages/game-selection-page'
import { isGameEnabled, loadGames } from '@/features/training/game-data'

function TrainingIndexPage() {
  return <GameSelectionPage
    title="Training setup"
    message="Choose a game to load its characters, inputs, and training options."
    games={Route.useLoaderData()}
    isAvailable={isGameEnabled}
    to={GAME_SELECTION_DESTINATION.TRAINING}
  />
}

export const Route = createFileRoute('/training/')({
  loader: loadGames,
  component: TrainingIndexPage,
})
