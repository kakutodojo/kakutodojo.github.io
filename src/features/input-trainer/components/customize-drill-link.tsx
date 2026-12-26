import { Trans } from '@lingui/react'
import { Link } from '@tanstack/react-router'
import { useInputTrainer } from './input-trainer-context'

export function CustomizeDrillLink({ exerciseId }: { exerciseId: string }) {
  const { game } = useInputTrainer()
  return <Link className="trainer-header-link" to="/input/$gameId/$exerciseId/customize" params={{ gameId: game.id, exerciseId }} search={(current) => current}><Trans id="inputTrainer.options.title" /></Link>
}
