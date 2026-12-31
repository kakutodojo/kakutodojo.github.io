import { Trans, useLingui } from '@lingui/react'
import { memo, useState, type ReactNode, type Ref } from 'react'
import type { InputQualityReport } from '@/engine/observers/input-quality'
import { formatDecimal } from '@/i18n/format'
import { CompactInputView } from '@/features/training/components/compact-input-view'
import { InputGraphView } from '@/features/training/components/input-graph-view'
import type { ControllerNotation, InputScheme } from '@/features/training/types'
import { getEarlyPresses } from '../attempt-cause'
import { getAttemptInputs } from '../attempt-inputs'
import { getAttemptReview, getAttemptTone, GRADE_LABELS, SCORE_DECIMAL_PLACES, type FeedbackContext } from '../drill-feedback'
import { DRILL_SIDES, type DrillSide } from '../drill-options'
import { FIRST_ATTEMPT_NUMBER, type DrillAttempt, type DrillResult } from '../drill-session'
import { getRawInputTimeline } from '../raw-inputs'
import { getAttemptEvidence } from '../session-diagnosis'
import { describeStage } from '../stage-details'
import { describeAttemptTiming } from '../timing-text'
import { DrillFeedbackBadge } from './drill-feedback-badge'
import { RawInputTimelineView } from './raw-input-timeline'

const PROGRAMMATIC_FOCUS_TAB_INDEX = -1

type AttemptInspectorProps = {
  gameId: string
  scheme: InputScheme
  side: DrillSide
  attempts: readonly DrillAttempt[]
  context: FeedbackContext
  stages: readonly { name: string; input: ReactNode }[]
  controllerNotation: ControllerNotation
  selectedResult?: DrillResult
  onSelectResult: (result: DrillResult | undefined) => void
  inspectorRef?: Ref<HTMLElement>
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

type AttemptDetailsProps = Omit<AttemptInspectorProps, 'attempts' | 'selectedResult' | 'onSelectResult' | 'inspectorRef'> & {
  attempt: DrillAttempt
  addsInputDelay: boolean
  onInputDelayChange: (addsInputDelay: boolean) => void
}

function AttemptDetails({ gameId, scheme, side, attempt, context, stages, controllerNotation, addsInputDelay, onInputDelayChange }: AttemptDetailsProps) {
  const { result, runs, times, holds, timing, ignoredTicks: tooSoonTicks } = attempt
  const { i18n } = useLingui()
  const { notation, drill: { goal, buttonWindowFrames } } = context
  const { player, facing } = DRILL_SIDES[side]
  const earlyTicks = result.report ? getEarlyPresses(result.report).map(({ tick }) => tick) : []
  const ignoredTicks = [...tooSoonTicks, ...earlyTicks]
  const { groups, items } = getAttemptInputs({ runs, facing, goal, ignoredTicks, ignoredLabel: i18n.t('inputTrainer.inspector.stageIgnored') })
  const view = { gameId, scheme, side: player }

  const { evidenceCause, badge, details } = getAttemptReview(result, context)
  const evidence = getAttemptEvidence(attempt, evidenceCause)
  const evidenceMarker = evidence && { ...evidence, label: badge.reason ?? badge.cue ?? badge.title }

  return <>
    <DrillFeedbackBadge feedback={badge} />
    <p className="attempt-score">{i18n.t('inputTrainer.inspector.score', { score: formatDecimal(i18n, attempt.score, SCORE_DECIMAL_PLACES) })}</p>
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
      buttonWindows={result.report?.analysis.buttonWindows}
      evidenceMarker={evidenceMarker}
    />
    {result.report && <StageResults report={result.report} context={context} stages={stages} />}
  </>
}

export const AttemptInspector = memo(function AttemptInspector({ attempts, selectedResult, onSelectResult, inspectorRef, ...details }: AttemptInspectorProps) {
  const { i18n } = useLingui()
  const [addsInputDelay, setAddsInputDelay] = useState(false)
  const latest = attempts.at(-1)
  const attempt = attempts.find(({ result }) => result === selectedResult) ?? latest

  return <section ref={inspectorRef} tabIndex={PROGRAMMATIC_FOCUS_TAB_INDEX} className="attempt-inspector" aria-label={i18n.t('inputTrainer.inspector.title')}>
    <h2><Trans id="inputTrainer.inspector.title" /></h2>
    {attempt ? <>
      <div className="attempt-list" role="group" aria-label={i18n.t('inputTrainer.inspector.attempts')}>
        {attempts.map((candidate, index) => {
          const number = index + FIRST_ATTEMPT_NUMBER
          const { success, report } = candidate.result
          const grade = success ? report?.grade : undefined
          const gradeLabel = grade ? i18n.t(GRADE_LABELS[grade]) : undefined
          let ariaLabel = i18n.t('inputTrainer.inspector.attemptFailed', { number })
          if (success && gradeLabel !== undefined) ariaLabel = i18n.t('inputTrainer.inspector.attemptSucceededWithGrade', { number, grade: gradeLabel })
          else if (success) ariaLabel = i18n.t('inputTrainer.inspector.attemptSucceeded', { number })
          return <button
            key={index}
            type="button"
            data-success={success}
            data-tone={getAttemptTone(candidate.result, details.context)}
            aria-pressed={candidate === attempt}
            aria-label={ariaLabel}
            onClick={() => onSelectResult(candidate === latest ? undefined : candidate.result)}
          >
            <span className="attempt-mark" aria-hidden="true">{success ? '✓' : '×'}</span>
            <span>{number}</span>
            {gradeLabel && <span className="attempt-grade">{gradeLabel}</span>}
          </button>
        })}
      </div>
      <AttemptDetails {...details} attempt={attempt} addsInputDelay={addsInputDelay} onInputDelayChange={setAddsInputDelay} />
    </> : <p className="input-empty"><Trans id="inputTrainer.inspector.empty" /></p>}
  </section>
})
