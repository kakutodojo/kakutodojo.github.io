import { createFileRoute } from '@tanstack/react-router'
import { GameTrainingPage } from '../../../pages/game-training-page'

export const Route = createFileRoute('/training/$gameId/')({ component: GameTrainingPage })
