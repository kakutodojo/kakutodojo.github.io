import { useLingui } from '@lingui/react'
import { useInputTrainer } from '@/features/input-trainer/components/input-trainer-context'
import { DrillTrainer } from '@/features/input-trainer/components/drill-trainer'
import { TrainerLayout } from '@/features/input-trainer/components/trainer-layout'
import { findExercise } from '@/features/input-trainer/exercises'

export function DrillPage({ exerciseId }: { exerciseId: string }) {
  const { game, exercises, scheme } = useInputTrainer()
  const { i18n } = useLingui()
  const { exercise, error } = findExercise(exercises, game, scheme, exerciseId, i18n)
  if (!exercise) return <TrainerLayout title={i18n.t('inputTrainer.exercise.unavailable')} message={error}>{null}</TrainerLayout>
  return <DrillTrainer key={exercise.id} exercise={exercise} />
}
