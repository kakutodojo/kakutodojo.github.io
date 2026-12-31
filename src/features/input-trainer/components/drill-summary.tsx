import { Trans, useLingui } from '@lingui/react'
import { memo, useMemo } from 'react'
import { CollapsiblePanel } from '@/features/training/components/collapsible-panel'
import { PLAYER_SIDE_LABELS } from '@/features/training/option-labels'
import type { ControllerNotation } from '@/features/training/types'
import { summarizeExerciseAttempts } from '@/engine/observers/input-quality'
import { DETAIL_SEPARATOR, formatAverageFrames, formatDecimal, formatFrames } from '@/i18n/format'
import { describeSessionDiagnosis } from '../diagnosis-text'
import { FEEDBACK_TONE, GRADE_LABELS, SCORE_DECIMAL_PLACES, type DrillFeedback, type FeedbackContext } from '../drill-feedback'
import { DRILL_SIDES } from '../drill-options'
import { FIRST_ATTEMPT_NUMBER, type DrillResult, type DrillSnapshot } from '../drill-session'
import { getTimingStats, hasTiming } from '../input-timing'
import { getPresses } from '../press-stats'
import { DIAGNOSIS_SCOPE, getSessionDiagnosis } from '../session-diagnosis'
import { describeTimingStats } from '../timing-text'
import { PressStatsTable } from './press-stats-table'
import { TimingStatsTable } from './timing-stats-table'

type DrillSummaryProps = Pick<DrillSnapshot, 'attempts' | 'side'>
  & Pick<FeedbackContext, 'drill' | 'notation' | 'directionNotation'>
  & {
    isStopped: boolean
    controllerNotation: ControllerNotation
    onInspectAttempt: (result: DrillResult) => void
  }

function InspectAttemptButton({ attempts, attemptIndex, onInspectAttempt }: Pick<DrillSummaryProps, 'attempts' | 'onInspectAttempt'> & { attemptIndex: number }) {
  const { i18n } = useLingui()
  return <button type="button" className="drill-diagnosis-link" onClick={() => onInspectAttempt(attempts[attemptIndex]!.result)}>
    {i18n.t('inputTrainer.diagnosis.inspectAttempt', { number: attemptIndex + FIRST_ATTEMPT_NUMBER })}
  </button>
}

export const DrillSummary = memo(function DrillSummary({
  attempts,
  side,
  isStopped,
  drill,
  notation,
  directionNotation,
  controllerNotation,
  onInspectAttempt,
}: DrillSummaryProps) {
  const { i18n } = useLingui()
  const { successes, bestStreak, grades, score, averageHit, averageMiss, averageFrames, fastestFrames } = useMemo(
    () => summarizeExerciseAttempts(attempts.map(({ result, score: attemptScore }) => ({ ...result, score: attemptScore }))),
    [attempts],
  )
  const timings = useMemo(() => attempts.map(({ timing }) => timing), [attempts])
  const timingStats = useMemo(() => getTimingStats(timings, drill.buttonWindowFrames), [timings, drill.buttonWindowFrames])
  const timingNotes = useMemo(() => describeTimingStats(timingStats, i18n, notation), [timingStats, i18n, notation])
  const presses = useMemo(() => getPresses(attempts), [attempts])
  const diagnosis = useMemo(() => getSessionDiagnosis(attempts, drill), [attempts, drill])
  const diagnosisText = useMemo(
    () => diagnosis && describeSessionDiagnosis(diagnosis, { i18n, drill, notation, directionNotation }),
    [diagnosis, i18n, drill, notation, directionNotation],
  )
  const hasDetails = presses.length > 0 || timings.some((timing) => hasTiming(timing))
  const hasSuccessOnlyMetrics = averageFrames !== undefined || fastestFrames !== undefined
  const { player } = DRILL_SIDES[side]
  const sideLabel = i18n.t(PLAYER_SIDE_LABELS[player])
  const summaryMeta = isStopped
    ? [sideLabel, i18n.t('inputTrainer.summary.stopped')].join(DETAIL_SEPARATOR)
    : sideLabel
  let diagnosisTone: DrillFeedback['tone'] = FEEDBACK_TONE.SUCCESS
  if (diagnosis?.scope === DIAGNOSIS_SCOPE.MISSES) diagnosisTone = FEEDBACK_TONE.FAILURE
  else if (diagnosis?.primaryCause) diagnosisTone = FEEDBACK_TONE.WARNING
  const formatScore = (value: number | undefined) => value === undefined ? undefined : formatDecimal(i18n, value, SCORE_DECIMAL_PLACES)
  const rows = [
    { id: 'successes', label: i18n.t('inputTrainer.status.successes'), value: i18n.t('inputTrainer.summary.successCount', { successes, attempts: attempts.length }) },
    { id: 'bestStreak', label: i18n.t('inputTrainer.summary.bestStreak'), value: bestStreak },
    { id: 'score', label: i18n.t('inputTrainer.summary.score'), value: formatScore(score) },
    { id: 'averageHit', label: i18n.t('inputTrainer.summary.averageHit'), value: formatScore(averageHit) },
    { id: 'averageMiss', label: i18n.t('inputTrainer.summary.averageMiss'), value: formatScore(averageMiss) },
    { id: 'averageLength', label: i18n.t('inputTrainer.summary.averageLength'), value: averageFrames === undefined ? undefined : formatAverageFrames(i18n, averageFrames) },
    { id: 'fastest', label: i18n.t('inputTrainer.summary.fastest'), value: fastestFrames === undefined ? undefined : formatFrames(i18n, fastestFrames) },
    ...Object.entries(GRADE_LABELS).map(([grade, label]) => ({ id: grade, label: i18n.t(label), value: grades[grade as keyof typeof grades] || undefined })),
  ]

  return <section className="drill-summary" aria-label={i18n.t('inputTrainer.summary.title')}>
    <div className="drill-summary-header">
      <h2><Trans id="inputTrainer.summary.title" /></h2>
      <p className="drill-config">{summaryMeta}</p>
    </div>
    {diagnosis && diagnosisText && <div className="drill-diagnosis" data-tone={diagnosisTone}>
      <p className="drill-diagnosis-headline">{diagnosisText.headline}</p>
      {diagnosisText.cue && <p className="drill-diagnosis-cue">{diagnosisText.cue}</p>}
      {diagnosisText.primaryAttemptIndex !== undefined && <InspectAttemptButton attempts={attempts} attemptIndex={diagnosisText.primaryAttemptIndex} onInspectAttempt={onInspectAttempt} />}
      {diagnosisText.otherCauses.length > 0 && <div className="drill-diagnosis-others">
        <p className="drill-diagnosis-subheading">
          {diagnosis.primaryCause ? <Trans id="inputTrainer.diagnosis.otherCauses" /> : <Trans id="inputTrainer.diagnosis.causesList" />}
        </p>
        <ul>
          {diagnosisText.otherCauses.map(({ group, label, count, attemptIndex }) => <li key={group}>
            <span>{i18n.t('inputTrainer.diagnosis.causeCount', { cause: label, count })}</span>
            <InspectAttemptButton attempts={attempts} attemptIndex={attemptIndex} onInspectAttempt={onInspectAttempt} />
          </li>)}
        </ul>
      </div>}
      {diagnosisText.consistency && <p className="drill-diagnosis-consistency">{diagnosisText.consistency}</p>}
      {timingNotes.length > 0 && <ul className="drill-diagnosis-notes" aria-label={i18n.t('inputTrainer.diagnosis.timingNotes')}>
        {timingNotes.map((text) => <li key={text}>{text}</li>)}
      </ul>}
    </div>}
    <dl>
      {rows.map(({ id, label, value }) => value === undefined ? null : <div key={id}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
    {score !== undefined && <p className="drill-summary-note">
      <Trans id="inputTrainer.summary.scoreNote" />
      {hasSuccessOnlyMetrics && <>{' '}<Trans id="inputTrainer.summary.lengthNote" /></>}
    </p>}
    {hasDetails && <CollapsiblePanel className="drill-summary-details" summary={i18n.t('inputTrainer.summary.statistics')} defaultOpen={false}>
      <TimingStatsTable stats={timingStats} />
      <PressStatsTable presses={presses} notation={notation} controllerNotation={controllerNotation} />
    </CollapsiblePanel>}
  </section>
})
