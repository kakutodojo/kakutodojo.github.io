import { useMemo } from 'react'
import { getParseErrorMessage } from '@/features/training/input-actions'
import { useInputTrainer } from './components/input-trainer-context'
import { resolveDrillOptions, type DrillSearch } from './drill-options'
import { createDrill, type Drill } from './drill-session'
import type { TrainerExercise } from './exercises'

type DrillCreation = { drill: Drill; error?: undefined } | { drill?: undefined; error: string }

const NO_CHANGES: DrillSearch = {}

export function useDrill(exercise: TrainerExercise) {
  const { game, scheme, settings, search } = useInputTrainer()
  const { side: savedSide, inputDelayFrames } = settings
  const { reps, side, delay, timeout, pause, firstTry, inputs, buttons } = search
  // Changing views must not restart the drill.
  const drillOptions = useMemo(
    () => resolveDrillOptions({ reps, side, delay, timeout, pause, firstTry, inputs, buttons }, { side: savedSide, inputDelayFrames }, exercise),
    [buttons, delay, exercise, firstTry, inputDelayFrames, inputs, pause, reps, savedSide, side, timeout],
  )
  const creation = useMemo((): DrillCreation => {
    try {
      return { drill: createDrill({ exercise, scheme, game, options: drillOptions }) }
    } catch (drillError) {
      return { error: getParseErrorMessage(drillError) }
    }
  }, [drillOptions, exercise, game, scheme])
  return { ...creation, options: { ...drillOptions, views: search.views ?? drillOptions.views } }
}

export function useDefaultDrillOptions(exercise: TrainerExercise) {
  const { settings } = useInputTrainer()
  return resolveDrillOptions(NO_CHANGES, settings, exercise)
}
