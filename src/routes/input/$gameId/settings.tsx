import { createFileRoute } from '@tanstack/react-router'
import { TrainerSettingsPage } from '@/pages/trainer-settings-page'

export const Route = createFileRoute('/input/$gameId/settings')({ component: TrainerSettingsPage })
