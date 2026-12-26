import { memo, useMemo } from 'react'
import { CollapsiblePanel } from '@/features/training/components/collapsible-panel'
import type { ControllerNotation } from '@/features/training/types'
import { summarizeExerciseAttempts } from '@/engine/observers/input-quality'
import { formatFrames, GRADE_LABELS, type FeedbackContext } from '../drill-feedback'
import type { DrillSnapshot } from '../drill-session'
import { hasTiming } from '../input-timing'
import { getPresses } from '../press-stats'
import { PressStatsTable } from './press-stats-table'
import { TimingStatsTable } from './timing-stats-table'

const AVERAGE_DECIMALS = 1

type DrillSummaryProps = Pick<DrillSnapshot, 'attempts' | 'holds'> & FeedbackContext & { controllerNotation: ControllerNotation }

export const DrillSummary = memo(function DrillSummary({ attempts, holds, drill, notation, controllerNotation }: DrillSummaryProps) {
  const { successes, bestStreak, grades, averageScore, averageFrames, fastestFrames } = useMemo(() => summarizeExerciseAttempts(attempts.map(({ result }) => result)), [attempts])
  const timings = useMemo(() => attempts.map(({ timing }) => timing), [attempts])
  const presses = useMemo(() => getPresses(holds, attempts.map(({ times }) => times)), [attempts, holds])
  const hasDetails = presses.length > 0 || timings.some((timing) => hasTiming(timing))
  const rows = [
    { label: 'Successes', value: `${successes} of ${attempts.length}` },
    { label: 'Best streak', value: bestStreak },
    { label: 'Average score', value: averageScore?.toFixed(0) },
    { label: 'Average length', value: averageFrames === undefined ? undefined : formatFrames(Number(averageFrames.toFixed(AVERAGE_DECIMALS))) },
    { label: 'Fastest', value: fastestFrames === undefined ? undefined : formatFrames(fastestFrames) },
    ...Object.entries(GRADE_LABELS).map(([grade, label]) => ({ label, value: grades[grade as keyof typeof grades] || undefined })),
  ]

  return <section className="drill-summary" aria-label="Drill summary">
    <h2>Drill summary</h2>
    <dl>
      {rows.map(({ label, value }) => value === undefined ? null : <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
    {hasDetails && <CollapsiblePanel className="drill-summary-details" summary="Timing and press statistics" defaultOpen={false}>
      <TimingStatsTable timings={timings} buttonWindowFrames={drill.buttonWindowFrames} notation={notation} />
      <PressStatsTable presses={presses} notation={notation} controllerNotation={controllerNotation} />
    </CollapsiblePanel>}
  </section>
})
