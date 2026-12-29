import { InputError } from '@/features/training/components/input-error'
import type { TrainerExercise } from '../exercises'
import { useDrill } from '../use-drill'
import { DrillLayout } from './drill-layout'
import { DrillRunner } from './drill-runner'

export function DrillTrainer({ exercise }: { exercise: TrainerExercise }) {
  const { drill, options, error } = useDrill(exercise)

  return drill
    ? <DrillRunner exercise={exercise} drill={drill} options={options} />
    : <DrillLayout exercise={exercise} side={options.side}><InputError error={error} role="alert" /></DrillLayout>
}
