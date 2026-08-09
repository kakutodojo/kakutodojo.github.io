import { useShallow } from 'zustand/shallow'
import { useGeneratorStore } from '../../store/generator-store'
import { selectGameTrainingConfigPreferences } from '../../store/generator-store-selectors'
import type { TrainingConfigPreferences } from './game-training-config'

export function useGameTrainingPreferences(): TrainingConfigPreferences {
  return useGeneratorStore(useShallow(selectGameTrainingConfigPreferences))
}
