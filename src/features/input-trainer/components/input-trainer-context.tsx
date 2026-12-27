import { createContext, useContext } from 'react'
import type { GamepadAssignmentState } from '@/features/controller/use-gamepad-assignments'
import type { InputScheme, PracticeGame } from '@/features/training/types'
import type { CommandNotation } from '@/lib/notation-format'
import type { TrainerSettings } from '@/store/input-trainer-store'
import type { DrillSearch } from '../drill-options'
import type { TrainerExercise } from '../exercises'

export type TrainerData = {
  game: PracticeGame
  exercises: readonly TrainerExercise[]
  scheme: InputScheme
}

export type InputTrainer = TrainerData & {
  untranslated: TrainerData
  settings: Required<TrainerSettings>
  updateSettings: (settings: TrainerSettings) => void
  notation: CommandNotation
  search: DrillSearch
  updateSearch: (search: DrillSearch) => void
  gamepadAssignments: GamepadAssignmentState
}

const InputTrainerContext = createContext<InputTrainer | undefined>(undefined)

export const InputTrainerProvider = InputTrainerContext.Provider

export function useInputTrainer(): InputTrainer {
  const trainer = useContext(InputTrainerContext)
  if (!trainer) throw new Error('useInputTrainer must be used within an input trainer route.')
  return trainer
}
