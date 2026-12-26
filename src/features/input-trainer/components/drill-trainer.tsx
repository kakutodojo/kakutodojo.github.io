import type { TrainerExercise } from '../exercises'
import { useDrill } from '../use-drill'
import { DrillRunner } from './drill-runner'

export function DrillTrainer({ exercise }: { exercise: TrainerExercise }) {
  const { drill, options, error } = useDrill(exercise)

  return <div className="drill">
    {drill ? <DrillRunner drill={drill} options={options} /> : <p className="input-error" role="alert">{error}</p>}
  </div>
}
