import { getReadableMotions } from '@/features/input-trainer/character-moves'
import { CustomizeDrillLink } from '@/features/input-trainer/components/customize-drill-link'
import { useInputTrainer } from '@/features/input-trainer/components/input-trainer-context'
import { DrillTrainer } from '@/features/input-trainer/components/drill-trainer'
import { TrainerLayout } from '@/features/input-trainer/components/trainer-layout'
import { findExercise, formatChosenButtons, formatChosenInputs, getChosenButtons, getChosenInputs, getDrillMessage, getExerciseTitle, UNAVAILABLE_EXERCISE_TITLE } from '@/features/input-trainer/exercises'

import { useSideNotation } from '@/features/input-trainer/use-side-notation'

export function DrillPage({ exerciseId }: { exerciseId: string }) {
  const { game, exercises, scheme, search, settings } = useInputTrainer()
  const notation = useSideNotation(search.side ?? settings.side)
  const { exercise, error } = findExercise(exercises, game, scheme, exerciseId)
  if (!exercise) return <TrainerLayout title={UNAVAILABLE_EXERCISE_TITLE} message={error}>{null}</TrainerLayout>
  const inputs = formatChosenInputs(getChosenInputs(exercise, getReadableMotions(exercise.moves, game, scheme), search.inputs, scheme.buttonAliases).chosen, notation)
  const buttons = formatChosenButtons(getChosenButtons(exercise, scheme, search.buttons).chosen, notation)
  return <TrainerLayout title={getExerciseTitle(exercise)} message={getDrillMessage(exercise, inputs, buttons)} drillId={exercise.id} headerAction={<CustomizeDrillLink exerciseId={exercise.id} />}><DrillTrainer key={exercise.id} exercise={exercise} /></TrainerLayout>
}
