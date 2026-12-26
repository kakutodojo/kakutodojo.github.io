import { createFileRoute, Outlet } from '@tanstack/react-router'
import { useLocalGamepad } from '@/features/controller/use-session-controllers'
import { InputTrainerProvider } from '@/features/input-trainer/components/input-trainer-context'
import { parseDrillSearch } from '@/features/input-trainer/drill-options'
import { useImmediateSearch } from '@/features/input-trainer/use-immediate-search'
import { useInputTrainerState } from '@/features/input-trainer/use-input-trainer-state'
import { GameStylesheet } from '@/features/training/components/game-stylesheet'
import { UnavailableGamePage } from '@/features/training/components/unavailable-game-page'
import { hasInputPractice, loadCharacters, loadGame } from '@/features/training/game-data'
import type { Character, Game } from '@/features/training/types'

function InputGameLayout() {
  const { game, characters } = Route.useLoaderData()

  if (!game) return <UnavailableGamePage backTo="/input" title="Game not found">This game is not available.</UnavailableGamePage>
  if (!hasInputPractice(game)) return <UnavailableGamePage backTo="/input" title={`${game.shortName} unavailable`}>{`${game.shortName} has no input practice yet.`}</UnavailableGamePage>
  return <InputTrainerRoute key={game.id} game={game} characters={characters} />
}

function InputTrainerRoute({ game, characters }: { game: Game; characters: Character[] }) {
  const { search, updateSearch } = useImmediateSearch(Route.useSearch({ structuralSharing: true }))
  const state = useInputTrainerState(game, characters, search)
  const gamepadAssignments = useLocalGamepad()

  if (!state) return <UnavailableGamePage backTo="/input" title={`${game.shortName} unavailable`}>{`No input scheme data is available for ${game.name}.`}</UnavailableGamePage>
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
