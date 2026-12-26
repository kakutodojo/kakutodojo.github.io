import { createFileRoute } from '@tanstack/react-router'
import { AppSettingsPage } from '@/pages/app-settings-page'

export const Route = createFileRoute('/settings')({ component: AppSettingsPage })
