import { useMemo } from 'react'
import { INPUT_EXERCISE_PHASE } from '@/engine/implementations/game-modes/input-exercise'
import { CONTROLLER_DEVICE, getBindingLabel, getGamepadStartLabel, START_CONTROL } from '@/features/controller/bindings'
import { LiveInputHistory } from '@/features/controller/components/live-input-history'
import { LiveVirtualController } from '@/features/controller/components/live-virtual-controller'
import { SESSION_STATUS, useInputSession, type SessionStatus } from '@/features/controller/use-input-session'
import { useStartControl } from '@/features/controller/use-start-control'
import { getAttemptFeedback, getLiveFeedback, type DrillFeedback, type FeedbackContext } from '../drill-feedback'
import { DRILL_SIDES, type DrillOptions } from '../drill-options'
import type { Drill, DrillSnapshot } from '../drill-session'
import { DRILL_VIEW } from '../drill-views'
import { getStageInputs } from '../input-tokens'
import { useSideNotation } from '../use-side-notation'
import { useTrainerControllers } from '../use-trainer-controllers'
import { AttemptInspector } from './attempt-inspector'
import { DrillStatus } from './drill-status'
import { DrillSummary } from './drill-summary'
import { useInputTrainer } from './input-trainer-context'
import { StageInput } from './stage-input'

function getShownFeedback({ attempts, phase, report }: DrillSnapshot, status: SessionStatus, context: FeedbackContext): DrillFeedback | undefined {
  if (status === SESSION_STATUS.IDLE) return undefined
  const isReading = phase === INPUT_EXERCISE_PHASE.LISTENING || phase === INPUT_EXERCISE_PHASE.READING
  if (status === SESSION_STATUS.RUNNING && isReading) return getLiveFeedback(report, context)
  const latest = attempts.at(-1)
  return latest && getAttemptFeedback(latest.result, context)
}

type DrillRunnerProps = {
  drill: Drill
  options: DrillOptions
}

export function DrillRunner({ drill, options }: DrillRunnerProps) {
  const { game, scheme, settings } = useInputTrainer()
  const { side, views } = options
  const { directionStyle, controllerNotation } = settings
  const notation = useSideNotation(side)
  const { controllers: { recorder, pollDevices, gamepadIndex, gamepads }, bindings } = useTrainerControllers({ isPlaying: true })
  const { snapshot, liveInput, status, start, stop } = useInputSession({ recorder, pollDevices, createSession: drill.createSession })
  useStartControl({ gamepadIndex, bindings, onStart: start })
  const context = useMemo(() => ({ notation, drill, directionNotation: scheme.directionNotation }), [drill, notation, scheme.directionNotation])
  const stages = useMemo(() => {
    const names = notation.formatStages(drill.goal)
    return getStageInputs(drill.goal, scheme, notation).map((stageOptions, index) => ({
      name: names[index] ?? '',
      input: <StageInput gameId={game.id} scheme={scheme} side={side} options={stageOptions} />,
    }))
  }, [drill, game, notation, scheme, side])
  const isRunning = status === SESSION_STATUS.RUNNING
  const showResults = status === SESSION_STATUS.FINISHED || status === SESSION_STATUS.STOPPED
  const { facing, player } = DRILL_SIDES[side]
  const display = { gameId: game.id, scheme, facing }
  const configuration = [scheme.name, player, `${options.inputDelayFrames}F input delay`, ...(options.firstTryOnly ? ['First try only'] : [])].join(' · ')
  const gamepad = gamepads.find(({ index }) => index === gamepadIndex)
  const gamepadShortcut = getGamepadStartLabel(bindings, gamepad?.buttonCount ?? 0, controllerNotation)
  const keyboardShortcut = bindings.keyboard[START_CONTROL.id] === undefined ? undefined : getBindingLabel(bindings, CONTROLLER_DEVICE.KEYBOARD, START_CONTROL.id)
  const shortcut = gamepadShortcut ?? keyboardShortcut
  const actions = <div className="drill-actions">
    <button type="button" className={isRunning ? 'side-option' : 'generate-button'} onClick={start}>
      {status === SESSION_STATUS.IDLE ? START_CONTROL.label : 'Restart drill'} {shortcut && <kbd title={gamepadShortcut ? 'Gamepad Start button' : undefined}>{shortcut}</kbd>}
    </button>
    {isRunning && <button type="button" className="side-option" onClick={stop}>Stop</button>}
  </div>

  const showController = views.includes(DRILL_VIEW.CONTROLLER)
  const showHistory = views.includes(DRILL_VIEW.HISTORY)
  const monitor = (showController || showHistory) && <div className="drill-monitor">
    {showController && <LiveVirtualController {...display} input={liveInput} directionStyle={directionStyle} showHeading />}
    {showHistory && <LiveInputHistory {...display} runs={snapshot.attemptRuns} />}
  </div>
  const inspector = views.includes(DRILL_VIEW.INSPECTOR) && (showResults || snapshot.attempts.length > 0) &&
    <AttemptInspector gameId={game.id} scheme={scheme} side={options.side} attempts={snapshot.attempts} holds={snapshot.holds} context={context} stages={stages} controllerNotation={controllerNotation} />

  return <>
    <div className="drill-workspace" data-review={showResults}>
      <DrillStatus snapshot={snapshot} status={status} stages={stages} reps={options.reps} configuration={configuration} actions={actions} feedback={getShownFeedback(snapshot, status, context)} />
      {monitor}
    </div>
    {(showResults || inspector) && <div className="drill-review">
      {inspector}
      {showResults && <DrillSummary attempts={snapshot.attempts} holds={snapshot.holds} {...context} controllerNotation={controllerNotation} />}
    </div>}
  </>
}
