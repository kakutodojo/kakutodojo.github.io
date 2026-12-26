import { createFileRoute } from '@tanstack/react-router'
import { CustomizeDrillPage } from '@/pages/customize-drill-page'

export const Route = createFileRoute('/input/$gameId/$exerciseId_/customize')({ component: CustomizeDrillRoute })

function CustomizeDrillRoute() {
  return <CustomizeDrillPage exerciseId={Route.useParams().exerciseId} />
}
