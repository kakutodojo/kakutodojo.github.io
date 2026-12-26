import { Trans, useLingui } from '@lingui/react'
import { Link } from '@tanstack/react-router'
import { Fragment, useState } from 'react'
import { INPUT_REF_KIND } from '@/lib/eddieinput-types'
import { describeExercise } from '../drill-session'
import { formatExercise, getExerciseDescription, isExerciseAvailable, type TrainerExercise } from '../exercises'
import { getStageInputs, joinTaps } from '../input-tokens'
import { matchesExercise } from '../search-options'
import { ANY_CHARACTER } from '../trainer-settings'
import { useSideNotation } from '../use-side-notation'
import { useInputTrainer } from './input-trainer-context'
import { OptionGroup } from './option-fields'
import { SearchSelect } from './search-select'
import { SideSelector } from './side-selector'
import { StageInput } from './stage-input'

function ExerciseInput({ exercise }: { exercise: TrainerExercise }) {
  const { game, scheme, settings, search } = useInputTrainer()
  const side = search.side ?? settings.side
  const notation = useSideNotation(side)
  const description = describeExercise(exercise, scheme)
  const stages = getStageInputs(notation.drawsMotions ? joinTaps(description) : description, scheme, notation)

  return <span className="drill-input" role="img" aria-label={formatExercise(exercise, notation)}>
    {stages.map((options, index) => <Fragment key={index}>
      {stages[index - 1]?.some(({ tokens }) => tokens.some(({ kind }) => kind === INPUT_REF_KIND.action)) && <span className="compact-input-separator">&gt;</span>}
      <StageInput gameId={game.id} scheme={scheme} side={side} options={options} />
    </Fragment>)}
  </span>
}

function ExerciseDescription({ exercise }: { exercise: TrainerExercise }) {
  const { i18n } = useLingui()
  const description = getExerciseDescription(exercise, i18n)
  return description === undefined ? null : <span className="exercise-description">{description}</span>
}

export function ExercisePicker() {
  const { game, exercises: allExercises, scheme, settings, search, updateSearch, updateSettings } = useInputTrainer()
  const { i18n } = useLingui()
  const [query, setQuery] = useState('')
  const available = allExercises.filter((exercise) => isExerciseAvailable(exercise, scheme))
  const characters = new Map(available.flatMap(({ character }) => character ? [[character.id, character.name]] : []))
  const selected = characters.has(settings.character) ? settings.character : ANY_CHARACTER
  const exercises = available.filter((exercise) =>
    (exercise.character?.id ?? ANY_CHARACTER) === selected && matchesExercise(exercise, query))
  const characterOptions = [{ id: ANY_CHARACTER, label: i18n.t('inputTrainer.picker.generalMotions') }, ...[...characters].map(([id, label]) => ({ id, label }))]
  const schemes = game.inputSchemes ?? []

  return <div className="exercise-picker">
    <div className="exercise-toolbar">
      {schemes.length > 1 && <OptionGroup label={i18n.t('common.controlScheme')} options={schemes.map(({ id, name }) => ({ id, label: name }))} selected={[scheme.id]} onChange={(value) => updateSearch({ scheme: value })} />}
      <SideSelector side={search.side ?? settings.side} onChange={(side) => updateSearch({ side })} />
      {characters.size > 0 && <SearchSelect label={i18n.t('common.character')} options={characterOptions} selected={selected} onChange={(character) => updateSettings({ character })} />}
      <label className="exercise-search"><Trans id="inputTrainer.picker.search" />
        <input type="text" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={i18n.t('inputTrainer.picker.searchPlaceholder')} />
      </label>
    </div>
    {exercises.length === 0 && <p className="input-empty" role="status"><Trans id="inputTrainer.picker.noResults" /></p>}
    <nav className="exercise-list" aria-label={i18n.t('inputTrainer.picker.exercises')}>
      {exercises.map((exercise) => <Link key={exercise.id} to="/input/$gameId/$exerciseId" params={{ gameId: game.id, exerciseId: exercise.id }} search={{ scheme: search.scheme, side: search.side }} className="game-card">
        <strong>{exercise.name}</strong>
        <ExerciseInput exercise={exercise} />
        <ExerciseDescription exercise={exercise} />
      </Link>)}
    </nav>
  </div>
}
