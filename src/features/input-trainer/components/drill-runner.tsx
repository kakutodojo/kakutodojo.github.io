import { msg } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { INPUT_EXERCISE_PHASE } from '@/engine/implementations/game-modes/input-exercise'
import { PASSING_SCORE } from '@/engine/implementations/game-modes/input-exercise-goal'
import { CONTROLLER_DEVICE, getBindingLabel, getGamepadStartLabel, START_CONTROL } from '@/features/controller/bindings'
import { LiveInputHistory } from '@/features/controller/components/live-input-history'
import { LiveVirtualController } from '@/features/controller/components/live-virtual-controller'
import { SESSION_STATUS, useInputSession, type SessionStatus } from '@/features/controller/use-input-session'
import { useStartControl } from '@/features/controller/use-start-control'
import { PLAYER_SIDE_LABELS } from '@/features/training/option-labels'
import { DETAIL_SEPARATOR } from '@/i18n/format'
import { getAttemptFeedback, getLiveFeedback, type DrillFeedback, type FeedbackContext } from '../drill-feedback'
import { DRILL_SIDE, DRILL_SIDES, type DrillOptions, type DrillSide } from '../drill-options'
import { getAttemptHistory, isReadingPhase, type Drill, type DrillResult, type DrillSnapshot } from '../drill-session'
import { DRILL_VIEW } from '../drill-views'
import type { TrainerExercise } from '../exercises'
import { getStageInputs } from '../input-tokens'
import { useSideNotation } from '../use-side-notation'
import { useTrainerControllers } from '../use-trainer-controllers'
import { AttemptInspector } from './attempt-inspector'
import { DrillLayout } from './drill-layout'
import { DrillStatus } from './drill-status'
import { DrillSummary } from './drill-summary'
import { useInputTrainer } from './input-trainer-context'
import { StageInput } from './stage-input'

const RETRY_AS_LABELS = {
  [DRILL_SIDE.P1]: msg({ id: 'inputTrainer.drill.retryAsPlayerOne' }),
  [DRILL_SIDE.P2]: msg({ id: 'inputTrainer.drill.retryAsPlayerTwo' }),
}

function getShownFeedback({ phase, report }: DrillSnapshot, status: SessionStatus, latestFeedback: DrillFeedback | undefined, context: FeedbackContext): DrillFeedback | undefined {
  if (status === SESSION_STATUS.IDLE) return undefined
  if (status === SESSION_STATUS.RUNNING && isReadingPhase(phase)) return getLiveFeedback(report, context)
  return phase === INPUT_EXERCISE_PHASE.CLOSING ? undefined : latestFeedback
}

type DrillRunnerProps = {
  exercise: TrainerExercise
  drill: Drill
  options: DrillOptions
}

export function DrillRunner({ exercise, drill, options }: DrillRunnerProps) {
  const { game, scheme, settings } = useInputTrainer()
  const { i18n } = useLingui()
  const { views } = options
  const { directionStyle, controllerNotation, historyRows } = settings
  const { controllers: { recorder, pollDevices, gamepadIndex, gamepads }, bindings } = useTrainerControllers({ isPlaying: true })
  const { snapshot, liveInput, status, start, stop } = useInputSession({ recorder, pollDevices, createSession: drill.createSession })
  const { side } = snapshot
  const isRunning = status === SESSION_STATUS.RUNNING
  const [selectedResult, setSelectedResult] = useState<DrillResult>()
  const [inspectRequests, setInspectRequests] = useState(0)
  const inspectorRef = useRef<HTMLElement>(null)
  useEffect(() => {
    if (inspectRequests === 0) return
    inspectorRef.current?.focus({ preventScroll: true })
    inspectorRef.current?.scrollIntoView({ block: 'start' })
  }, [inspectRequests])
  const startRun = useCallback((runSide: DrillSide = side) => {
    setInspectRequests(0)
    setSelectedResult(undefined)
    start(() => drill.createSession({ side: runSide }))
  }, [drill, side, start])
  const inspectAttempt = useCallback((result: DrillResult) => {
    setSelectedResult(result)
    setInspectRequests((requests) => requests + 1)
  }, [])
  useStartControl({ gamepadIndex, bindings, onStart: isRunning ? undefined : startRun })
  const notation = useSideNotation(side)
  const context = useMemo(() => ({ i18n, notation, drill, directionNotation: scheme.directionNotation }), [drill, i18n, notation, scheme.directionNotation])
  const latestResult = snapshot.attempts.at(-1)?.result
  const latestFeedback = useMemo(() => latestResult && getAttemptFeedback(latestResult, context), [latestResult, context])
  const stages = useMemo(() => {
    const names = notation.formatStages(drill.goal)
    return getStageInputs(drill.goal, scheme, notation).map((stageOptions, index) => ({
      name: names[index] ?? '',
      input: <StageInput gameId={game.id} scheme={scheme} side={side} options={stageOptions} />,
    }))
  }, [drill, game, notation, scheme, side])
  const showResults = status === SESSION_STATUS.FINISHED || status === SESSION_STATUS.STOPPED
  const { facing, player, other } = DRILL_SIDES[side]
  const display = { gameId: game.id, scheme, facing }
  const configuration = [scheme.name, i18n.t(PLAYER_SIDE_LABELS[player]), i18n.t('inputTrainer.drill.inputDelay', { frameCount: options.inputDelayFrames }), ...(options.minScore > PASSING_SCORE.MIN ? [i18n.t('inputTrainer.drill.minScore', { score: options.minScore })] : [])].join(DETAIL_SEPARATOR)
  const gamepad = gamepads.find(({ index }) => index === gamepadIndex)
  const gamepadShortcut = getGamepadStartLabel(bindings, gamepad?.buttonCount ?? 0, controllerNotation, i18n)
  const keyboardShortcut = getBindingLabel(bindings, CONTROLLER_DEVICE.KEYBOARD, START_CONTROL.id, i18n)
  const shortcut = gamepadShortcut ?? keyboardShortcut
  const actions = <div className="drill-actions" data-results={showResults}>
    {isRunning
      ? <button key="stop" type="button" className="side-option drill-stop" onClick={stop}><Trans id="inputTrainer.drill.stop" /></button>
      : <button key="start" type="button" className="generate-button" onClick={() => startRun()}>
        {showResults ? i18n.t('inputTrainer.drill.retry') : i18n.t('inputTrainer.drill.start')} {shortcut && <kbd title={gamepadShortcut ? i18n.t('inputTrainer.drill.gamepadStartButton') : undefined}>{shortcut}</kbd>}
      </button>}
    {showResults && <button type="button" className="side-option" onClick={() => startRun(other)}>{i18n.t(RETRY_AS_LABELS[other])}</button>}
  </div>

  const showController = views.includes(DRILL_VIEW.CONTROLLER)
  const showHistory = views.includes(DRILL_VIEW.HISTORY)
  const showInspector = views.includes(DRILL_VIEW.INSPECTOR) || inspectRequests > 0
  const { runs: historyRuns, attemptNumber: historyAttemptNumber } = useMemo(() => getAttemptHistory(snapshot, selectedResult), [snapshot, selectedResult])
  const historyLabel = historyAttemptNumber === undefined ? undefined : i18n.t('inputTrainer.history.attempt', { number: historyAttemptNumber })
  const inspector = showInspector &&
    <AttemptInspector
      gameId={game.id}
      scheme={scheme}
      side={side}
      attempts={snapshot.attempts}
      context={context}
      stages={stages}
      controllerNotation={controllerNotation}
      selectedResult={selectedResult}
      onSelectResult={setSelectedResult}
      inspectorRef={inspectorRef}
    />
  const reviewAside = (showHistory || showResults) && <div className="drill-review-aside">
    {showHistory && <LiveInputHistory key={historyAttemptNumber} {...display} runs={historyRuns} label={historyLabel} visibleRows={historyRows} />}
    {showResults && <DrillSummary attempts={snapshot.attempts} side={side} isStopped={status === SESSION_STATUS.STOPPED} {...context} controllerNotation={controllerNotation} onInspectAttempt={inspectAttempt} />}
  </div>

  return <DrillLayout exercise={exercise} side={side}>
    <div className="drill-workspace" data-review={showResults}>
      <DrillStatus snapshot={snapshot} status={status} stages={stages} reps={options.reps} configuration={configuration} actions={actions} feedback={getShownFeedback(snapshot, status, latestFeedback, context)} />
      {showController && <LiveVirtualController {...display} input={liveInput} directionStyle={directionStyle} showHeading />}
    </div>
    {(inspector || reviewAside) && <div className="drill-review">
      {inspector}
      {reviewAside}
    </div>}
  </DrillLayout>
}
