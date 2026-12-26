import { useLingui } from '@lingui/react'
import { useNavigate } from '@tanstack/react-router'
import { getCharacterChoices, type TrainerExercise } from '../exercises'
import { useInputTrainer } from './input-trainer-context'
import { SearchSelect } from './search-select'

export function CharacterSelect({ exercise }: { exercise: TrainerExercise }) {
  const { game, exercises } = useInputTrainer()
  const { i18n } = useLingui()
  const navigate = useNavigate()
  const choices = getCharacterChoices(exercises, exercise, i18n.t('inputTrainer.options.anyCharacter'))
  if (choices.every(({ id }) => id === exercise.id)) return null

  const openDrill = (exerciseId: string) => {
    void navigate({ to: '/input/$gameId/$exerciseId/customize', params: { gameId: game.id, exerciseId }, search: (current) => current, replace: true })
  }

  return <SearchSelect label={i18n.t('common.character')} options={choices} selected={exercise.id} onChange={openDrill} />
}
