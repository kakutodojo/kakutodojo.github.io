import { useLingui } from '@lingui/react'
import { getReadableMotions } from '@/features/input-trainer/character-moves'
import { CustomizeDrillLink } from '@/features/input-trainer/components/customize-drill-link'
import { useInputTrainer } from '@/features/input-trainer/components/input-trainer-context'
import { DrillTrainer } from '@/features/input-trainer/components/drill-trainer'
import { TrainerLayout } from '@/features/input-trainer/components/trainer-layout'
import { findExercise, formatChosenButtons, formatChosenInputs, getChosenButtons, getChosenInputs, getDrillMessage, getExerciseTitle } from '@/features/input-trainer/exercises'
import { useSideNotation } from '@/features/input-trainer/use-side-notation'

export function DrillPage({ exerciseId }: { exerciseId: string }) {
  const { game, exercises, scheme, search, settings } = useInputTrainer()
  const { i18n } = useLingui()
  const notation = useSideNotation(search.side ?? settings.side)
  const { exercise, error } = findExercise(exercises, game, scheme, exerciseId, i18n)
  if (!exercise) return <TrainerLayout title={i18n.t('inputTrainer.exercise.unavailable')} message={error}>{null}</TrainerLayout>
  const inputs = formatChosenInputs(getChosenInputs(exercise, getReadableMotions(exercise.moves, game, scheme), search.inputs, scheme.buttonAliases).chosen, notation, i18n)
  const buttons = formatChosenButtons(getChosenButtons(exercise, scheme, search.buttons).chosen, notation, i18n)
  return <TrainerLayout title={getExerciseTitle(exercise)} message={getDrillMessage(exercise, i18n, inputs, buttons)} drillId={exercise.id} headerAction={<CustomizeDrillLink exerciseId={exercise.id} />}><DrillTrainer key={exercise.id} exercise={exercise} /></TrainerLayout>
}
