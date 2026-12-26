import { ExercisePicker } from '@/features/input-trainer/components/exercise-picker'
import { TrainerLayout } from '@/features/input-trainer/components/trainer-layout'

export function ExercisePickerPage() {
  return <TrainerLayout title="Choose an exercise" message="Pick an input to drill." isPicker><ExercisePicker /></TrainerLayout>
}
