import { useLingui } from '@lingui/react'
import { createFileRoute } from '@tanstack/react-router'
import { GAME_SELECTION_DESTINATION } from '@/features/training/components/game-list'
import { hasInputPractice, loadGames } from '@/features/training/game-data'
import { GameSelectionPage } from '@/pages/game-selection-page'

export const Route = createFileRoute('/input/')({
  loader: loadGames,
  component: InputTrainerRoute,
})

function InputTrainerRoute() {
  const { i18n } = useLingui()
  return <GameSelectionPage
    title={i18n.t('common.inputPractice')}
    message={i18n.t('gameSelection.inputPracticeHelp')}
    games={Route.useLoaderData()}
    isAvailable={hasInputPractice}
    to={GAME_SELECTION_DESTINATION.PRACTICE}
  />
}
