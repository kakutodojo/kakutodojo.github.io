import { createFileRoute } from '@tanstack/react-router'
import { TrainingPage } from '../../pages/training-page'
import { loadGames } from '../../features/training/game-data'

function TrainingIndexPage() {
  return <TrainingPage games={Route.useLoaderData()} />
}

export const Route = createFileRoute('/training/')({
  loader: loadGames,
  component: TrainingIndexPage,
})
