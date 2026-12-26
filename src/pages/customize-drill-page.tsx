import { DrillOptionsPanel } from '@/features/input-trainer/components/drill-options-panel'
import { useInputTrainer } from '@/features/input-trainer/components/input-trainer-context'
import { TrainerLayout } from '@/features/input-trainer/components/trainer-layout'
import { findExercise, formatExercise, getExerciseTitle, UNAVAILABLE_EXERCISE_TITLE } from '@/features/input-trainer/exercises'

import { useSideNotation } from '@/features/input-trainer/use-side-notation'

export function CustomizeDrillPage({ exerciseId }: { exerciseId: string }) {
  const { game, exercises, scheme, search, settings } = useInputTrainer()
  const notation = useSideNotation(search.side ?? settings.side)
  const { exercise, error } = findExercise(exercises, game, scheme, exerciseId)
  if (!exercise) return <TrainerLayout title={UNAVAILABLE_EXERCISE_TITLE} message={error}>{null}</TrainerLayout>
  return <TrainerLayout title="Customize drill" message={`${getExerciseTitle(exercise)}, ${formatExercise(exercise, notation)}`} drillId={exercise.id} isCustomize>
    <DrillOptionsPanel exercise={exercise} />
  </TrainerLayout>
}
