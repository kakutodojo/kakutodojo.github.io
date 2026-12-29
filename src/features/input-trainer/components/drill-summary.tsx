import { Trans, useLingui } from '@lingui/react'
import { memo, useMemo } from 'react'
import { CollapsiblePanel } from '@/features/training/components/collapsible-panel'
import { PLAYER_SIDE_LABELS } from '@/features/training/option-labels'
import type { ControllerNotation } from '@/features/training/types'
import { summarizeExerciseAttempts } from '@/engine/observers/input-quality'
import { DETAIL_SEPARATOR, formatFrames } from '@/i18n/format'
import { GRADE_LABELS, type FeedbackContext } from '../drill-feedback'
import { DRILL_SIDES } from '../drill-options'
import type { DrillSnapshot } from '../drill-session'
import { hasTiming } from '../input-timing'
import { getPresses } from '../press-stats'
import { PressStatsTable } from './press-stats-table'
import { TimingStatsTable } from './timing-stats-table'

const AVERAGE_SCORE_DECIMAL_PLACES = 0
const AVERAGE_FRAME_DECIMAL_PLACES = 1

type DrillSummaryProps = Pick<DrillSnapshot, 'attempts' | 'side'> & Pick<FeedbackContext, 'drill' | 'notation'> & { isStopped: boolean; controllerNotation: ControllerNotation }

export const DrillSummary = memo(function DrillSummary({ attempts, side, isStopped, drill, notation, controllerNotation }: DrillSummaryProps) {
  const { i18n } = useLingui()
  const { successes, bestStreak, grades, averageScore, averageFrames, fastestFrames } = useMemo(() => summarizeExerciseAttempts(attempts.map(({ result }) => result)), [attempts])
  const timings = useMemo(() => attempts.map(({ timing }) => timing), [attempts])
  const presses = useMemo(() => getPresses(attempts), [attempts])
  const hasDetails = presses.length > 0 || timings.some((timing) => hasTiming(timing))
  const { player } = DRILL_SIDES[side]
  const sideLabel = i18n.t(PLAYER_SIDE_LABELS[player])
  const summaryMeta = isStopped
    ? [sideLabel, i18n.t('inputTrainer.summary.stopped')].join(DETAIL_SEPARATOR)
    : sideLabel
  const rows = [
    { id: 'successes', label: i18n.t('inputTrainer.status.successes'), value: i18n.t('inputTrainer.summary.successCount', { successes, attempts: attempts.length }) },
    { id: 'bestStreak', label: i18n.t('inputTrainer.summary.bestStreak'), value: bestStreak },
    { id: 'averageScore', label: i18n.t('inputTrainer.summary.averageScore'), value: averageScore?.toFixed(AVERAGE_SCORE_DECIMAL_PLACES) },
    { id: 'averageLength', label: i18n.t('inputTrainer.summary.averageLength'), value: averageFrames === undefined ? undefined : formatFrames(i18n, Number(averageFrames.toFixed(AVERAGE_FRAME_DECIMAL_PLACES))) },
    { id: 'fastest', label: i18n.t('inputTrainer.summary.fastest'), value: fastestFrames === undefined ? undefined : formatFrames(i18n, fastestFrames) },
    ...Object.entries(GRADE_LABELS).map(([grade, label]) => ({ id: grade, label: i18n.t(label), value: grades[grade as keyof typeof grades] || undefined })),
  ]

  return <section className="drill-summary" aria-label={i18n.t('inputTrainer.summary.title')}>
    <div className="drill-summary-header">
      <h2><Trans id="inputTrainer.summary.title" /></h2>
      <p className="drill-config">{summaryMeta}</p>
    </div>
    <dl>
      {rows.map(({ id, label, value }) => value === undefined ? null : <div key={id}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
    {hasDetails && <CollapsiblePanel className="drill-summary-details" summary={i18n.t('inputTrainer.summary.statistics')} defaultOpen={false}>
      <TimingStatsTable timings={timings} buttonWindowFrames={drill.buttonWindowFrames} notation={notation} />
      <PressStatsTable presses={presses} notation={notation} controllerNotation={controllerNotation} />
    </CollapsiblePanel>}
  </section>
})
