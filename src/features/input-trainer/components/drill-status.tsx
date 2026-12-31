import { msg } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react'
import { INPUT_EXERCISE_PHASE } from '@/engine/implementations/game-modes/input-exercise'
import { SESSION_STATUS, type SessionStatus } from '@/features/controller/use-input-session'
import { DETAIL_SEPARATOR } from '@/i18n/format'
import type { ReactNode } from 'react'
import type { DrillFeedback } from '../drill-feedback'
import type { DrillSnapshot } from '../drill-session'
import { DrillFeedbackBadge } from './drill-feedback-badge'

const GO_PROMPT = msg({ id: 'inputTrainer.status.go' })
const PHASE_LABELS = {
  [INPUT_EXERCISE_PHASE.COUNTDOWN]: msg({ id: 'inputTrainer.status.waitForGo' }),
  [INPUT_EXERCISE_PHASE.LISTENING]: GO_PROMPT,
  [INPUT_EXERCISE_PHASE.READING]: GO_PROMPT,
  [INPUT_EXERCISE_PHASE.CLOSING]: GO_PROMPT,
  [INPUT_EXERCISE_PHASE.FEEDBACK]: msg({ id: 'inputTrainer.status.waitForNext' }),
  [INPUT_EXERCISE_PHASE.COMPLETE]: msg({ id: 'inputTrainer.status.complete' }),
}
const READY_HINT = msg({ id: 'inputTrainer.status.hintReady' })
const ACTIVE_HINT = msg({ id: 'inputTrainer.status.hintActive' })
const PHASE_HINTS: Partial<Record<DrillSnapshot['phase'], typeof READY_HINT>> = {
  [INPUT_EXERCISE_PHASE.COUNTDOWN]: msg({ id: 'inputTrainer.status.hintCountdown' }),
  [INPUT_EXERCISE_PHASE.LISTENING]: ACTIVE_HINT,
  [INPUT_EXERCISE_PHASE.READING]: ACTIVE_HINT,
  [INPUT_EXERCISE_PHASE.CLOSING]: ACTIVE_HINT,
  [INPUT_EXERCISE_PHASE.FEEDBACK]: ACTIVE_HINT,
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
  if (endedAttempt) {
    const shown = endedAttempt.result.report
    if (!shown) return 0
    return shown.completed ? stageCount : shown.analysis.stage
  }
  if (!report) return 0
  return Math.min(report.analysis.stage, Math.max(0, stageCount - 1))
}

export function DrillStatus({ snapshot, status, stages, reps, configuration, feedback, actions }: DrillStatusProps) {
  const { i18n } = useLingui()
  const isRunning = status === SESSION_STATUS.RUNNING
  const completedStages = status === SESSION_STATUS.IDLE ? 0 : countCompletedStages(snapshot, stages.length)
  const timeLeft = isRunning ? snapshot.timeLeft : undefined
  const isStopped = status === SESSION_STATUS.STOPPED
  const showResults = isStopped || status === SESSION_STATUS.FINISHED
  const nextRep = snapshot.phase === INPUT_EXERCISE_PHASE.FEEDBACK ? 0 : 1
  const currentRep = isStopped ? snapshot.attempts.length : Math.min(snapshot.attempts.length + nextRep, reps)
  const activePhaseLabel = isStopped ? i18n.t('inputTrainer.status.stopped') : i18n.t(PHASE_LABELS[snapshot.phase])
  const statusLabel = status === SESSION_STATUS.IDLE ? i18n.t('inputTrainer.status.ready') : activePhaseLabel
  const phaseLabel = showResults
    ? [statusLabel, i18n.t('inputTrainer.status.successCount', { successes: snapshot.successes, attempts: snapshot.attempts.length })].join(DETAIL_SEPARATOR)
    : statusLabel
  const emptyHint = status === SESSION_STATUS.IDLE ? READY_HINT : PHASE_HINTS[snapshot.phase]

  return <section className="drill-status" aria-label={i18n.t('inputTrainer.status.title')}>
    <div className="drill-status-header">
      <p className="drill-config">{configuration}</p>
      <dl className="drill-counters">
        <div><dt><Trans id="inputTrainer.status.rep" /></dt><dd>{currentRep} / {reps}</dd></div>
        <div><dt><Trans id="inputTrainer.status.successes" /></dt><dd>{snapshot.successes}</dd></div>
        <div><dt><Trans id="inputTrainer.status.streak" /></dt><dd>{snapshot.streak}</dd></div>
      </dl>
    </div>
    <div className="drill-prompt" data-phase={isRunning ? snapshot.phase : undefined}>
      <ol className="drill-stages" aria-label={i18n.t('inputTrainer.status.inputToEnter')}>
        {stages.map(({ name, input }, index) => <li
          key={index}
          className={index < completedStages ? 'is-done' : undefined}
          aria-current={isRunning && index === completedStages ? 'step' : undefined}
        ><span className="drill-input" role="img" aria-label={name}>{input}</span></li>)}
      </ol>
      <p className="drill-phase">{phaseLabel}</p>
      <progress
        className="drill-time-left"
        aria-label={snapshot.phase === INPUT_EXERCISE_PHASE.COUNTDOWN ? i18n.t('inputTrainer.status.countdown') : i18n.t('inputTrainer.status.timeLeft')}
        max={timeLeft?.frames}
        value={timeLeft?.remainingFrames ?? 0}
        data-active={timeLeft !== undefined}
        data-phase={snapshot.phase}
      />
    </div>
    <div className="drill-status-footer">
      <div className="drill-feedback-slot">
        <div className="drill-live-feedback" role="status">
          {showResults && <p className="drill-result-announcement">{phaseLabel}</p>}
          {feedback && <DrillFeedbackBadge feedback={feedback} />}
        </div>
        {!feedback && emptyHint && <p className="drill-feedback-hint">{i18n.t(emptyHint)}</p>}
      </div>
      {actions}
    </div>
  </section>
}
