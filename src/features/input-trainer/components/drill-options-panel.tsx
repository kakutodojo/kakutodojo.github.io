import { Link } from '@tanstack/react-router'
import { useId } from 'react'
import { MIN_REPS } from '@/engine/implementations/game-modes/input-exercise-goal'
import { getInputChoices } from '@/lib/chosen-inputs'
import { getReadableMotions } from '../character-moves'
import { MAX_DELAY_FRAMES, MAX_REPS, MIN_DELAY_FRAMES, PAUSE_SECONDS, SECONDS_STEP, TIMEOUT_SECONDS, type DrillSearch } from '../drill-options'
import { DRILL_VIEW_LABELS, DRILL_VIEWS, type DrillView } from '../drill-views'
import { getButtonChoices, getChosenButtons, getChosenInputs, type TrainerExercise } from '../exercises'
import { useDefaultDrillOptions, useDrill } from '../use-drill'
import { useSideNotation } from '../use-side-notation'
import { CharacterSelect } from './character-select'
import { DrillShareButton } from './drill-share-button'
import { useInputTrainer } from './input-trainer-context'
import { NumberField, OptionGroup } from './option-fields'
import { SideSelector } from './side-selector'

const ANY = 'any'
const VIEW_OPTIONS = DRILL_VIEWS.map((id) => ({ id, label: DRILL_VIEW_LABELS[id] }))

export function DrillOptionsPanel({ exercise }: { exercise: TrainerExercise }) {
  const { game, scheme, updateSearch } = useInputTrainer()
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
      label: 'Inputs that count',
      chosen: getChosenInputs(exercise, motions, options.inputs, scheme.buttonAliases).chosen,
      choices: getInputChoices(exercise.input, motions, scheme.buttonAliases).map((id) => ({ id, label: notation.formatInput(id) })),
    },
    {
      key: 'buttons',
      label: 'Buttons that count',
      chosen: getChosenButtons(exercise, scheme, options.buttons).chosen,
      choices: getButtonChoices(exercise, scheme).map((id) => ({ id, label: notation.formatPart(id) })),
    },
  ] as const
  const toggleChoice = ({ key, chosen }: typeof choiceGroups[number], choice: string) => {
    const next = chosen.includes(choice) ? chosen.filter((other) => other !== choice) : [...chosen, choice]
    updateSearch({ [key]: choice === ANY || next.length === 0 ? undefined : next })
  }

  return <section className="trainer-panel drill-options-panel" aria-label="Drill options">
    <div className="drill-option-groups">
      <CharacterSelect exercise={exercise} />
      <SideSelector side={side} onChange={(nextSide) => updateSearch({ side: nextSide })} />
      {choiceGroups.filter(({ choices }) => choices.length > 0).map((group) => <OptionGroup
        key={group.key}
        label={group.label}
        multiple
        options={[{ id: ANY, label: 'Any' }, ...group.choices]}
        selected={group.chosen.length > 0 ? group.chosen : [ANY]}
        onChange={(choice) => toggleChoice(group, choice)}
      />)}
    </div>
    <div className="drill-numbers">
      <NumberField label="Reps" {...getNumberProps('reps', reps, defaults.reps)} minimum={MIN_REPS} maximum={MAX_REPS} />
      <NumberField label="Input delay (frames)" {...getNumberProps('delay', inputDelayFrames, defaults.inputDelayFrames)} minimum={MIN_DELAY_FRAMES} maximum={MAX_DELAY_FRAMES} />
      <NumberField label="Time for each move (seconds)" {...getNumberProps('timeout', timeoutSeconds, defaults.timeoutSeconds)} minimum={TIMEOUT_SECONDS.MIN} maximum={TIMEOUT_SECONDS.MAX} step={SECONDS_STEP} />
      <NumberField label="Time between attempts (seconds)" {...getNumberProps('pause', pauseSeconds, defaults.pauseSeconds)} minimum={PAUSE_SECONDS.MIN} maximum={PAUSE_SECONDS.MAX} step={SECONDS_STEP} />
    </div>
    <label className="checkbox-setting">
      <input type="checkbox" checked={firstTryOnly} onChange={(event) => updateSearch({ firstTry: event.target.checked || undefined })} aria-describedby={firstTryHelpId} />
      First try only
    </label>
    <p className="input-help" id={firstTryHelpId}>Fails the attempt if the move comes out only after a failed try.</p>
    {error !== undefined && <p className="input-error" role="alert">{error}</p>}
    <OptionGroup label="Show" options={VIEW_OPTIONS} selected={views} onChange={toggleView} multiple />
    <div className="trainer-form-actions">
      <Link to="/input/$gameId/$exerciseId" params={{ gameId: game.id, exerciseId: exercise.id }} search={(current) => current} className="generate-button">Return to drill</Link>
      <DrillShareButton exerciseId={exercise.id} options={options} />
    </div>
  </section>
}
