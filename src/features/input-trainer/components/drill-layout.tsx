import { useLingui } from '@lingui/react'
import { useMemo, type ReactNode } from 'react'
import { getReadableMotions } from '../character-moves'
import type { DrillSide } from '../drill-options'
import { formatChosenButtons, formatChosenInputs, getChosenButtons, getDrillMessage, getExerciseTitle, getPickedInputs, type TrainerExercise } from '../exercises'
import { useSideNotation } from '../use-side-notation'
import { CustomizeDrillLink } from './customize-drill-link'
import { useInputTrainer } from './input-trainer-context'
import { TrainerLayout } from './trainer-layout'

type DrillLayoutProps = {
  exercise: TrainerExercise
  side: DrillSide
  children: ReactNode
}

export function DrillLayout({ exercise, side, children }: DrillLayoutProps) {
  const { game, scheme, search } = useInputTrainer()
  const { i18n } = useLingui()
  const notation = useSideNotation(side)
  const message = useMemo(() => {
    const { choices, picked } = getPickedInputs(exercise, getReadableMotions(exercise.moves, game, scheme), search.inputs, scheme.buttonAliases)
    const buttons = getChosenButtons(exercise, scheme, search.buttons)
    return getDrillMessage(exercise, i18n, formatChosenInputs(choices.length > 1 ? picked : [], notation, i18n), formatChosenButtons(buttons.chosen, notation, i18n))
  }, [exercise, game, i18n, notation, scheme, search.buttons, search.inputs])
  const headerAction = useMemo(() => <CustomizeDrillLink exerciseId={exercise.id} />, [exercise.id])
  return <TrainerLayout title={getExerciseTitle(exercise)} message={message} drillId={exercise.id} headerAction={headerAction}>
    <div className="drill">{children}</div>
  </TrainerLayout>
}
