import { useLingui } from '@lingui/react'
import { DrillOptionsPanel } from '@/features/input-trainer/components/drill-options-panel'
import { useInputTrainer } from '@/features/input-trainer/components/input-trainer-context'
import { TrainerLayout } from '@/features/input-trainer/components/trainer-layout'
import { findExercise, formatExercise, getExerciseTitle } from '@/features/input-trainer/exercises'
import { useSideNotation } from '@/features/input-trainer/use-side-notation'

export function CustomizeDrillPage({ exerciseId }: { exerciseId: string }) {
  const { game, exercises, scheme, search, settings } = useInputTrainer()
  const { i18n } = useLingui()
  const notation = useSideNotation(search.side ?? settings.side)
  const { exercise, error } = findExercise(exercises, game, scheme, exerciseId, i18n)
  if (!exercise) return <TrainerLayout title={i18n.t('inputTrainer.exercise.unavailable')} message={error}>{null}</TrainerLayout>
  return <TrainerLayout title={i18n.t('inputTrainer.options.customizeDrill')} message={`${getExerciseTitle(exercise)}, ${formatExercise(exercise, notation)}`} drillId={exercise.id} isCustomize>
    <DrillOptionsPanel exercise={exercise} />
  </TrainerLayout>
}
