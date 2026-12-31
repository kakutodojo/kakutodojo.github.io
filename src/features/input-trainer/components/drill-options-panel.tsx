import { msg } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react'
import { Link } from '@tanstack/react-router'
import { MIN_REPS, PASSING_SCORE } from '@/engine/implementations/game-modes/input-exercise-goal'
import { InputError } from '@/features/training/components/input-error'
import { getReadableMotions } from '../character-moves'
import { MAX_DELAY_FRAMES, MAX_REPS, MIN_DELAY_FRAMES, SECONDS_STEP, TIMEOUT_SECONDS, type DrillSearch } from '../drill-options'
import { DRILL_VIEW, DRILL_VIEWS, type DrillView } from '../drill-views'
import { getButtonChoices, getChosenButtons, getPickedInputs, type TrainerExercise } from '../exercises'
import { useDefaultDrillOptions, useDrill } from '../use-drill'
import { useSideNotation } from '../use-side-notation'
import { CharacterSelect } from './character-select'
import { DrillShareButton } from './drill-share-button'
import { useInputTrainer } from './input-trainer-context'
import { NumberField, OptionGroup } from './option-fields'
import { PauseField } from './pause-field'
import { SideSelector } from './side-selector'

const VIEW_LABELS = {
  [DRILL_VIEW.CONTROLLER]: msg({ id: 'common.controller' }),
  [DRILL_VIEW.HISTORY]: msg({ id: 'controller.history.title' }),
  [DRILL_VIEW.INSPECTOR]: msg({ id: 'inputTrainer.inspector.title' }),
}

const ANY = 'any'

export function DrillOptionsPanel({ exercise }: { exercise: TrainerExercise }) {
  const { game, scheme, updateSearch } = useInputTrainer()
  const { i18n } = useLingui()
  const { options, error } = useDrill(exercise)
  const defaults = useDefaultDrillOptions(exercise)
  const notation = useSideNotation(options.side)
  const motions = getReadableMotions(exercise.moves, game, scheme)
  const { side, reps, inputDelayFrames, timeoutSeconds, pauseSeconds, minScore, views } = options

  const getNumberProps = (key: keyof Pick<DrillSearch, 'reps' | 'delay' | 'timeout' | 'minScore'>, value: number, defaultValue: number) => ({
    value,
    isDefault: value === defaultValue,
    onChange: (next: number) => updateSearch({ [key]: next }),
    onReset: () => updateSearch({ [key]: undefined }),
  })

  const toggleView = (view: DrillView) => updateSearch({ views: views.includes(view) ? views.filter((shown) => shown !== view) : [...views, view] })

  const inputs = getPickedInputs(exercise, motions, options.inputs, scheme.buttonAliases)

  const choiceGroups = [
    {
      key: 'inputs',
      label: i18n.t('inputTrainer.options.countedInputs'),
      anyLabel: i18n.t('inputTrainer.options.anyInput'),
      chosen: inputs.picked,
      choices: inputs.choices.map((id) => ({ id, label: notation.formatInput(id) })),
    },
    {
      key: 'buttons',
      label: i18n.t('inputTrainer.options.countedButtons'),
      anyLabel: i18n.t('inputTrainer.options.anyButton'),
      chosen: getChosenButtons(exercise, scheme, options.buttons).chosen,
      choices: getButtonChoices(exercise, scheme).map((id) => ({ id, label: notation.formatPart(id) })),
    },
  ] as const
  const toggleChoice = ({ key, chosen }: typeof choiceGroups[number], choice: string) => {
    const next = chosen.includes(choice) ? chosen.filter((other) => other !== choice) : [...chosen, choice]
    updateSearch({ [key]: choice === ANY || next.length === 0 ? undefined : next })
  }

  return <section className="trainer-panel drill-options-panel" aria-label={i18n.t('inputTrainer.options.title')}>
    <div className="drill-option-groups">
      <CharacterSelect exercise={exercise} />
      <SideSelector side={side} onChange={(nextSide) => updateSearch({ side: nextSide })} />
      {choiceGroups.filter(({ choices }) => choices.length > 1).map((group) => <OptionGroup
        key={group.key}
        label={group.label}
        multiple
        options={[{ id: ANY, label: group.anyLabel }, ...group.choices]}
        selected={group.chosen.length > 0 ? group.chosen : [ANY]}
        onChange={(choice) => toggleChoice(group, choice)}
      />)}
    </div>
    <div className="drill-numbers">
      <NumberField label={i18n.t('inputTrainer.options.reps')} {...getNumberProps('reps', reps, defaults.reps)} minimum={MIN_REPS} maximum={MAX_REPS} />
      <NumberField label={i18n.t('inputTrainer.options.inputDelay')} {...getNumberProps('delay', inputDelayFrames, defaults.inputDelayFrames)} minimum={MIN_DELAY_FRAMES} maximum={MAX_DELAY_FRAMES} />
      <NumberField label={i18n.t('inputTrainer.options.moveTime')} {...getNumberProps('timeout', timeoutSeconds, defaults.timeoutSeconds)} minimum={TIMEOUT_SECONDS.MIN} maximum={TIMEOUT_SECONDS.MAX} step={SECONDS_STEP} />
      <NumberField label={i18n.t('inputTrainer.options.minScore')} {...getNumberProps('minScore', minScore, defaults.minScore)} minimum={PASSING_SCORE.MIN} maximum={PASSING_SCORE.MAX} />
    </div>
    <PauseField value={pauseSeconds} defaultValue={defaults.pauseSeconds} onChange={updateSearch} />
    {error !== undefined && <InputError error={error} role="alert" />}
    <OptionGroup label={i18n.t('inputTrainer.options.shownPanels')} options={DRILL_VIEWS.map((id) => ({ id, label: i18n.t(VIEW_LABELS[id]) }))} selected={views} onChange={toggleView} multiple />
    <div className="trainer-form-actions">
      <Link to="/input/$gameId/$exerciseId" params={{ gameId: game.id, exerciseId: exercise.id }} search={(current) => current} className="generate-button"><Trans id="inputTrainer.options.returnToDrill" /></Link>
      <DrillShareButton exerciseId={exercise.id} options={options} />
    </div>
  </section>
}
