import { INPUT_EXERCISE_PHASE } from '@/engine/implementations/game-modes/input-exercise'
import { SESSION_STATUS, type SessionStatus } from '@/features/controller/use-input-session'
import type { ReactNode } from 'react'
import type { DrillFeedback } from '../drill-feedback'
import type { DrillSnapshot } from '../drill-session'
import { DRILL_GO_LABEL } from '../exercises'
import { DrillFeedbackBadge } from './drill-feedback-badge'

const PHASE_LABELS: Readonly<Record<DrillSnapshot['phase'], string>> = {
  [INPUT_EXERCISE_PHASE.COUNTDOWN]: `Wait for “${DRILL_GO_LABEL}”`,
  [INPUT_EXERCISE_PHASE.LISTENING]: DRILL_GO_LABEL,
  [INPUT_EXERCISE_PHASE.READING]: DRILL_GO_LABEL,
  [INPUT_EXERCISE_PHASE.FEEDBACK]: 'Wait for the next one',
  [INPUT_EXERCISE_PHASE.COMPLETE]: 'Drill complete',
}

type DrillStatusProps = {
  snapshot: DrillSnapshot
  status: SessionStatus
  stages: readonly { name: string; input: ReactNode }[]
  reps: number
  configuration: string
  feedback: DrillFeedback | undefined
  actions: ReactNode
}

function countCompletedStages({ endedAttempt, report }: DrillSnapshot, stageCount: number): number {
  const shown = endedAttempt ? endedAttempt.result.report : report
  if (!shown) return 0
  return shown.completed ? stageCount : shown.analysis.stage
}

export function DrillStatus({ snapshot, status, stages, reps, configuration, feedback, actions }: DrillStatusProps) {
  const isRunning = status === SESSION_STATUS.RUNNING
  const completedStages = status === SESSION_STATUS.IDLE ? 0 : countCompletedStages(snapshot, stages.length)
  const timeLeft = isRunning ? snapshot.timeLeft : undefined
  const isStopped = status === SESSION_STATUS.STOPPED
  const isComplete = status === SESSION_STATUS.FINISHED
  const nextRep = snapshot.phase === INPUT_EXERCISE_PHASE.FEEDBACK ? 0 : 1
  const currentRep = isStopped ? snapshot.attempts.length : Math.min(snapshot.attempts.length + nextRep, reps)
  const activePhaseLabel = isStopped ? 'Drill stopped' : PHASE_LABELS[snapshot.phase]
  const phaseLabel = status === SESSION_STATUS.IDLE ? 'Ready to practice' : activePhaseLabel

  return <section className="drill-status" aria-label="Drill status" data-running={isRunning}>
    <div className="drill-status-header">
      <p className="drill-config">{configuration}</p>
      <dl className="drill-counters">
        <div><dt>Rep</dt><dd>{currentRep} / {reps}</dd></div>
        <div><dt>Successes</dt><dd>{snapshot.successes}</dd></div>
        <div><dt>Streak</dt><dd>{snapshot.streak}</dd></div>
      </dl>
    </div>
    <div className="drill-prompt" data-phase={isRunning ? snapshot.phase : undefined}>
      <ol className="drill-stages" aria-label="Input to enter">
        {stages.map(({ name, input }, index) => <li
          key={index}
          className={index < completedStages ? 'is-done' : undefined}
          aria-current={isRunning && index === completedStages ? 'step' : undefined}
        ><span className="drill-input" role="img" aria-label={name}>{input}</span></li>)}
      </ol>
      <p className="drill-phase">{phaseLabel}</p>
      <progress
        className="drill-time-left"
        aria-label={snapshot.phase === INPUT_EXERCISE_PHASE.COUNTDOWN ? 'Countdown' : 'Time left'}
        max={timeLeft?.frames}
        value={timeLeft?.remainingFrames ?? 0}
        data-active={timeLeft !== undefined}
        data-phase={snapshot.phase}
      />
    </div>
    <div className="drill-status-footer">
      <div className="drill-live-feedback" role="status">
        {feedback && <DrillFeedbackBadge feedback={feedback} />}
        {(isComplete || isStopped) && <p>{snapshot.successes} of {snapshot.attempts.length} successful</p>}
      </div>
      {actions}
    </div>
  </section>
}
