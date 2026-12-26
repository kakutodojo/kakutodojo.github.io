import { msg } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react'
import { Link } from '@tanstack/react-router'
import { useId } from 'react'
import { MIN_REPS } from '@/engine/implementations/game-modes/input-exercise-goal'
import { InputError } from '@/features/training/components/input-error'
import { getInputChoices } from '@/lib/chosen-inputs'
import { getReadableMotions } from '../character-moves'
import { MAX_DELAY_FRAMES, MAX_REPS, MIN_DELAY_FRAMES, PAUSE_SECONDS, SECONDS_STEP, TIMEOUT_SECONDS, type DrillSearch } from '../drill-options'
import { DRILL_VIEW, DRILL_VIEWS, type DrillView } from '../drill-views'
import { getButtonChoices, getChosenButtons, getChosenInputs, type TrainerExercise } from '../exercises'
import { useDefaultDrillOptions, useDrill } from '../use-drill'
import { useSideNotation } from '../use-side-notation'
import { CharacterSelect } from './character-select'
import { DrillShareButton } from './drill-share-button'
import { useInputTrainer } from './input-trainer-context'
import { NumberField, OptionGroup } from './option-fields'
import { SideSelector } from './side-selector'

const VIEW_LABELS = {
  [DRILL_VIEW.CONTROLLER]: msg({ id: 'common.controller' }),
  [DRILL_VIEW.HISTORY]: msg({ id: 'inputTrainer.options.inputHistory' }),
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
  const firstTryHelpId = useId()
  const { side, reps, inputDelayFrames, timeoutSeconds, pauseSeconds, firstTryOnly, views } = options

  const getNumberProps = (key: keyof Pick<DrillSearch, 'reps' | 'delay' | 'timeout' | 'pause'>, value: number, defaultValue: number) => ({
    value,
    isDefault: value === defaultValue,
    onChange: (next: number) => updateSearch({ [key]: next }),
    onReset: () => updateSearch({ [key]: undefined }),
  })

  const toggleView = (view: DrillView) => updateSearch({ views: views.includes(view) ? views.filter((shown) => shown !== view) : [...views, view] })

  const choiceGroups = [
    {
      key: 'inputs',
      label: i18n.t('inputTrainer.options.countedInputs'),
      anyLabel: i18n.t('inputTrainer.options.anyInput'),
      chosen: getChosenInputs(exercise, motions, options.inputs, scheme.buttonAliases).chosen,
      choices: getInputChoices(exercise.input, motions, scheme.buttonAliases).map((id) => ({ id, label: notation.formatInput(id) })),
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
      {choiceGroups.filter(({ choices }) => choices.length > 0).map((group) => <OptionGroup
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
      <NumberField label={i18n.t('inputTrainer.options.attemptInterval')} {...getNumberProps('pause', pauseSeconds, defaults.pauseSeconds)} minimum={PAUSE_SECONDS.MIN} maximum={PAUSE_SECONDS.MAX} step={SECONDS_STEP} />
    </div>
    <label className="checkbox-setting">
      <input type="checkbox" checked={firstTryOnly} onChange={(event) => updateSearch({ firstTry: event.target.checked || undefined })} aria-describedby={firstTryHelpId} />
      <Trans id="inputTrainer.options.firstTryOnly" />
    </label>
    <p className="input-help" id={firstTryHelpId}><Trans id="inputTrainer.options.firstTryOnlyHelp" /></p>
    {error !== undefined && <InputError error={error} role="alert" />}
    <OptionGroup label={i18n.t('inputTrainer.options.shownPanels')} options={DRILL_VIEWS.map((id) => ({ id, label: i18n.t(VIEW_LABELS[id]) }))} selected={views} onChange={toggleView} multiple />
    <div className="trainer-form-actions">
      <Link to="/input/$gameId/$exerciseId" params={{ gameId: game.id, exerciseId: exercise.id }} search={(current) => current} className="generate-button"><Trans id="inputTrainer.options.returnToDrill" /></Link>
      <DrillShareButton exerciseId={exercise.id} options={options} />
    </div>
  </section>
}
