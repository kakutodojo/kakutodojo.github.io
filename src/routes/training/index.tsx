import { useLingui } from '@lingui/react'
import { createFileRoute } from '@tanstack/react-router'
import { GAME_SELECTION_DESTINATION } from '@/features/training/components/game-list'
import { GameSelectionPage } from '@/pages/game-selection-page'
import { isGameEnabled, loadGames } from '@/features/training/game-data'

function TrainingIndexPage() {
  const { i18n } = useLingui()
  return <GameSelectionPage
    title={i18n.t('common.trainingSetup')}
    message={i18n.t('gameSelection.trainingHelp')}
    games={Route.useLoaderData()}
    isAvailable={isGameEnabled}
    to={GAME_SELECTION_DESTINATION.TRAINING}
  />
}

export const Route = createFileRoute('/training/')({
  loader: loadGames,
  component: TrainingIndexPage,
})
