import { useLingui } from '@lingui/react'
import { ExercisePicker } from '@/features/input-trainer/components/exercise-picker'
import { TrainerLayout } from '@/features/input-trainer/components/trainer-layout'

export function ExercisePickerPage() {
  const { i18n } = useLingui()
  return <TrainerLayout title={i18n.t('inputTrainer.picker.title')} message={i18n.t('inputTrainer.picker.help')} isPicker><ExercisePicker /></TrainerLayout>
}
