import { createFileRoute } from '@tanstack/react-router'
import { ExercisePickerPage } from '@/pages/exercise-picker-page'

export const Route = createFileRoute('/input/$gameId/')({ component: ExercisePickerPage })
