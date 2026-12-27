import { Trans, useLingui } from '@lingui/react'
import { memo, useState, type ReactNode } from 'react'
import type { InputSourceHold } from '@/engine'
import type { InputQualityReport } from '@/engine/observers/input-quality'
import { CompactInputView } from '@/features/training/components/compact-input-view'
import { InputGraphView } from '@/features/training/components/input-graph-view'
import type { ControllerNotation, InputScheme } from '@/features/training/types'
import { getEarlyPresses } from '../attempt-cause'
import { getAttemptInputs } from '../attempt-inputs'
import { getAttemptReview, type FeedbackContext } from '../drill-feedback'
import { DRILL_SIDES, type DrillSide } from '../drill-options'
import type { DrillAttempt } from '../drill-session'
import { getRawInputTimeline } from '../raw-inputs'
import { describeStage } from '../stage-details'
import { describeAttemptTiming } from '../timing-text'
import { DrillFeedbackBadge } from './drill-feedback-badge'
import { RawInputTimelineView } from './raw-input-timeline'

const FIRST_ATTEMPT_NUMBER = 1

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
  const { i18n } = useLingui()
  return <ol className="stage-results" aria-label={i18n.t('inputTrainer.inspector.stageResults')}>
    {stages.map(({ name, input }, index) => {
      const stage = report.stages[index]
      const isCompleted = stage?.completed === true
      return <li key={index} data-completed={isCompleted}>
        <strong className="drill-input" role="img" aria-label={name}>{input}</strong>
        <span>{isCompleted ? i18n.t('inputTrainer.inspector.stageCompleted') : i18n.t('inputTrainer.inspector.stageNotCompleted')}</span>
        {stage && <ul>{describeStage(stage, notation, i18n).map((detail, detailIndex) => <li key={detailIndex}>{detail}</li>)}</ul>}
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
  const { i18n } = useLingui()
  const { notation, drill: { goal, buttonWindowFrames } } = context
  const { player, facing } = DRILL_SIDES[side]
  const earlyTicks = result.report ? getEarlyPresses(result.report).map(({ tick }) => tick) : []
  const ignoredTicks = [...tooSoonTicks, ...earlyTicks]
  const { groups, items } = getAttemptInputs({ runs, facing, goal, ignoredTicks, ignoredLabel: i18n.t('inputTrainer.inspector.stageIgnored') })
  const view = { gameId, scheme, side: player }

  const { badge, details } = getAttemptReview(result, context)

  return <>
    <DrillFeedbackBadge feedback={badge} />
    {details.length > 0 && <ul className="attempt-feedback-details" aria-label={i18n.t('inputTrainer.inspector.details')}>
      {details.map((detail, index) => <li key={index}>{detail}</li>)}
    </ul>}
    {groups.length > 0 && <div className="attempt-trace">
      <h3><Trans id="inputTrainer.inspector.enteredInput" /></h3>
      <CompactInputView {...view} result={{ groups }} ariaLabel={i18n.t('inputTrainer.inspector.enteredInput')} />
    </div>}
    <div className="attempt-trace">
      <h3><Trans id="inputTrainer.inspector.frameByFrame" /></h3>
      <InputGraphView {...view} items={items} ariaLabel={i18n.t('inputTrainer.inspector.frameByFrame')} emptyLabel={i18n.t('inputTrainer.inspector.nothingEntered')} />
    </div>
    <RawInputTimelineView
      gameId={gameId}
      scheme={scheme}
      facing={facing}
      timeline={getRawInputTimeline({ attempt: times, holds, runs, addsInputDelay })}
      attemptStartMs={times.startMs}
      controllerNotation={controllerNotation}
      timing={describeAttemptTiming(timing, buttonWindowFrames, i18n, notation)}
      inputDelayFrames={times.inputDelayFrames}
      addsInputDelay={addsInputDelay}
      onInputDelayChange={onInputDelayChange}
    />
    {result.report && <StageResults report={result.report} context={context} stages={stages} />}
  </>
}

export const AttemptInspector = memo(function AttemptInspector({ attempts, ...details }: AttemptInspectorProps) {
  const { i18n } = useLingui()
  const [selection, setSelection] = useState<DrillAttempt>()
  const [addsInputDelay, setAddsInputDelay] = useState(false)
  const latest = attempts.at(-1)
  const attempt = selection && attempts.includes(selection) ? selection : latest

  return <section className="attempt-inspector" aria-label={i18n.t('inputTrainer.inspector.title')}>
    <h2><Trans id="inputTrainer.inspector.title" /></h2>
    {attempt ? <>
      <div className="attempt-list" role="group" aria-label={i18n.t('inputTrainer.inspector.attempts')}>
        {attempts.map((candidate, index) => {
          const number = index + FIRST_ATTEMPT_NUMBER
          const { success } = candidate.result
          return <button
            key={index}
            type="button"
            data-success={success}
            aria-pressed={candidate === attempt}
            aria-label={success ? i18n.t('inputTrainer.inspector.attemptSucceeded', { number }) : i18n.t('inputTrainer.inspector.attemptFailed', { number })}
            onClick={() => setSelection(candidate === latest ? undefined : candidate)}
          ><span aria-hidden="true">{success ? '✓' : '×'}</span>{number}</button>
        })}
      </div>
      <AttemptDetails {...details} attempt={attempt} addsInputDelay={addsInputDelay} onInputDelayChange={setAddsInputDelay} />
    </> : <p className="input-empty"><Trans id="inputTrainer.inspector.empty" /></p>}
  </section>
})
