import { memo, useState, type ReactNode } from 'react'
import type { InputSourceHold } from '@/engine'
import type { InputQualityReport } from '@/engine/observers/input-quality'
import { CompactInputView } from '@/features/training/components/compact-input-view'
import { InputGraphView } from '@/features/training/components/input-graph-view'
import type { ControllerNotation, InputScheme } from '@/features/training/types'
import { getAttemptInputs } from '../attempt-inputs'
import { getAttemptFeedback, getEarlyPresses, type FeedbackContext } from '../drill-feedback'
import { DRILL_SIDES, type DrillSide } from '../drill-options'
import type { DrillAttempt } from '../drill-session'
import { getRawInputTimeline } from '../raw-inputs'
import { describeStage } from '../stage-details'
import { describeAttemptTiming } from '../timing-text'
import { DrillFeedbackBadge } from './drill-feedback-badge'
import { RawInputTimelineView } from './raw-input-timeline'

type AttemptInspectorProps = {
  gameId: string
  scheme: InputScheme
  side: DrillSide
  attempts: readonly DrillAttempt[]
  holds: readonly InputSourceHold[]
  context: FeedbackContext
  stages: readonly { name: string; input: ReactNode }[]
  controllerNotation: ControllerNotation
}

function StageResults({ report, context: { notation }, stages }: Pick<AttemptInspectorProps, 'context' | 'stages'> & { report: InputQualityReport }) {
  return <ol className="stage-results" aria-label="Result of each part">
    {stages.map(({ name, input }, index) => {
      const stage = report.stages[index]
      const isCompleted = stage?.completed === true
      return <li key={index} data-completed={isCompleted}>
        <strong className="drill-input" role="img" aria-label={name}>{input}</strong>
        <span>{isCompleted ? 'Completed' : 'Not completed'}</span>
        {stage && <ul>{describeStage(stage, notation).map((detail, detailIndex) => <li key={detailIndex}>{detail}</li>)}</ul>}
      </li>
    })}
  </ol>
}

type AttemptDetailsProps = Omit<AttemptInspectorProps, 'attempts'> & {
  attempt: DrillAttempt
  addsInputDelay: boolean
  onInputDelayChange: (addsInputDelay: boolean) => void
}

function AttemptDetails({ gameId, scheme, side, attempt: { result, runs, times, timing, ignoredTicks: tooSoonTicks }, holds, context, stages, controllerNotation, addsInputDelay, onInputDelayChange }: AttemptDetailsProps) {
  const { player, facing } = DRILL_SIDES[side]
  const earlyTicks = result.report ? getEarlyPresses(result.report).map(({ tick }) => tick) : []
  const ignoredTicks = [...tooSoonTicks, ...earlyTicks]
  const { groups, items } = getAttemptInputs({ runs, facing, goal: context.drill.goal, ignoredTicks })
  const view = { gameId, scheme, side: player }
  const { buttonWindowFrames } = context.drill

  return <>
    <DrillFeedbackBadge feedback={getAttemptFeedback(result, context)} />
    {groups.length > 0 && <div className="attempt-trace">
      <h3>What you entered</h3>
      <CompactInputView {...view} result={{ groups }} ariaLabel="What you entered" />
    </div>}
    <div className="attempt-trace">
      <h3>Frame by frame</h3>
      <InputGraphView {...view} items={items} ariaLabel="Frame by frame" emptyLabel="Nothing was entered." />
    </div>
    <RawInputTimelineView
      gameId={gameId}
      scheme={scheme}
      facing={facing}
      timeline={getRawInputTimeline({ attempt: times, holds, runs, addsInputDelay })}
      attemptStartMs={times.startMs}
      controllerNotation={controllerNotation}
      timing={describeAttemptTiming(timing, buttonWindowFrames, context.notation)}
      inputDelayFrames={times.inputDelayFrames}
      addsInputDelay={addsInputDelay}
      onInputDelayChange={onInputDelayChange}
    />
    {result.report && <StageResults report={result.report} context={context} stages={stages} />}
  </>
}

export const AttemptInspector = memo(function AttemptInspector({ attempts, ...details }: AttemptInspectorProps) {
  const [selection, setSelection] = useState<DrillAttempt>()
  const [addsInputDelay, setAddsInputDelay] = useState(false)
  const latest = attempts.at(-1)
  const attempt = selection && attempts.includes(selection) ? selection : latest

  return <section className="attempt-inspector" aria-label="Attempt inspector">
    <h2>Attempt inspector</h2>
    {attempt ? <>
      <div className="attempt-list" role="group" aria-label="Attempts">
        {attempts.map((candidate, index) => <button
          key={index}
          type="button"
          data-success={candidate.result.success}
          aria-pressed={candidate === attempt}
          aria-label={`Attempt ${index + 1}: ${candidate.result.success ? 'success' : 'failed'}`}
          onClick={() => setSelection(candidate === latest ? undefined : candidate)}
        ><span aria-hidden="true">{candidate.result.success ? '✓' : '×'}</span>{index + 1}</button>)}
      </div>
      <AttemptDetails {...details} attempt={attempt} addsInputDelay={addsInputDelay} onInputDelayChange={setAddsInputDelay} />
    </> : <p className="input-empty">Each attempt appears here with its frames and timing.</p>}
  </section>
})
