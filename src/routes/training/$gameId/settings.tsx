import { createFileRoute } from '@tanstack/react-router'
import { GameSettingsPage } from '../../../pages/game-settings-page'

export const Route = createFileRoute('/training/$gameId/settings')({ component: GameSettingsPage })
