import { createFileRoute } from '@tanstack/react-router'
import { DrillPage } from '@/pages/drill-page'

export const Route = createFileRoute('/input/$gameId/$exerciseId')({ component: DrillRoute })

function DrillRoute() {
  return <DrillPage exerciseId={Route.useParams().exerciseId} />
}
