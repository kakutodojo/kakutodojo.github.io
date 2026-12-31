import { useMemo } from 'react'
import { useInputTrainer } from './components/input-trainer-context'
import { resolveDrillOptions, type DrillSearch } from './drill-options'
import { createDrill, type Drill } from './drill-session'
import type { TrainerExercise } from './exercises'

type DrillCreation = { drill: Drill; error?: undefined } | { drill?: undefined; error: unknown }

const NO_CHANGES: DrillSearch = {}

export function useDrill(exercise: TrainerExercise) {
  const { untranslated: { game, scheme, exercises }, settings, search } = useInputTrainer()
  // Locale changes must preserve drill progress.
  const untranslatedExercise = exercises.find(({ id }) => id === exercise.id) ?? exercise
  const { side: savedSide, inputDelayFrames } = settings
  const { reps, side, delay, timeout, pause, pauseMax, minScore, inputs, buttons } = search
  // Changing views must not restart the drill.
  const drillOptions = useMemo(
    () => resolveDrillOptions({ reps, side, delay, timeout, pause, pauseMax, minScore, inputs, buttons }, { side: savedSide, inputDelayFrames }, untranslatedExercise),
    [buttons, delay, inputDelayFrames, inputs, minScore, pause, pauseMax, reps, savedSide, side, timeout, untranslatedExercise],
  )
  const creation = useMemo((): DrillCreation => {
    try {
      return { drill: createDrill({ exercise: untranslatedExercise, scheme, game, options: drillOptions }) }
    } catch (error) {
      return { error }
    }
  }, [drillOptions, game, scheme, untranslatedExercise])
  const { drill, error } = creation
  const cancelledMoveName = exercise.cancelledMove?.name
  const shownDrill = useMemo(() => drill && { ...drill, cancelledMoveName }, [cancelledMoveName, drill])
  return { drill: shownDrill, error, options: { ...drillOptions, views: search.views ?? drillOptions.views } }
}

export function useDefaultDrillOptions(exercise: TrainerExercise) {
  const { settings } = useInputTrainer()
  return resolveDrillOptions(NO_CHANGES, settings, exercise)
}
