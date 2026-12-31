import { describe, expect, it } from 'vitest'
import { DEFAULT_I18N } from '@/i18n/messages'
import { createFrameInputSource, parseFrames } from '@/engine/implementations/2d/sequence/test-harness'
import { ATTEMPT_END_REASON, INPUT_EXERCISE_PHASE } from '@/engine/implementations/game-modes/input-exercise'
import { INPUT_GRADE } from '@/engine/observers/graders'
import { BUTTON_EDGE, INPUT_EDGE_KIND, INPUT_EDGE_SOURCE, type InputEdge } from '@/engine'
import { DIRECTION_STEP, type SignFacing } from '@/engine/implementations/2d/directions'
import { STICK_CONTROL } from '@/engine/implementations/controllers/stick'
import { createInputRecorder, type InputRuns } from '@/features/controller/input-recorder'
import { FRAME_MILLISECONDS } from '@/features/controller/frame-clock'
import { DEFAULT_FRAMES_PER_SECOND } from '@/features/training/constants'
import type { InputExercise } from '@/features/training/types'
import { createCommandNotation } from '@/lib/notation-format'
import { isNotationProfileId, NOTATION_PROFILES, type NotationProfileId } from '@/lib/notation-profiles'
import { getAttemptInputs } from './attempt-inputs'
import { getEarlyPresses } from './attempt-cause'
import { FEEDBACK_TONE, getAttemptFeedback, getAttemptReview, getLiveFeedback } from './drill-feedback'
import { DRILL_SIDE, DRILL_SIDES, PAUSE_SECONDS, resolveDrillOptions, type DrillSearch, type DrillSide } from './drill-options'
import { createDrill, describeExercise, getAttemptHistory, type DrillAttempt, type DrillGame } from './drill-session'
import { isExerciseAvailable } from './exercises'
import { isDrillView } from './drill-views'
import { getStageInputs, joinTaps } from './input-tokens'
import { getPresses } from './press-stats'
import { getRawInputTimeline, PRESS_RECORDING_LIMIT_FRAMES } from './raw-inputs'
import { resolveTrainerSettings } from './trainer-settings'
import { COUNTDOWN, startTestDrill, WAIT_FOR_GRADING } from '@tests/drill'
import { GAMES, getPracticeGame, SF6_GAME_ID, TEST_INPUT_READER } from '@tests/games'

const SF6 = getPracticeGame(SF6_GAME_ID)
const SCHEME = { actions: ['LP', 'MP', 'LK', 'MK'], buttonAliases: { P: ['LP', 'MP'], K: ['LK', 'MK'] }, buttonPriority: [['MP', 'MK'], ['LP', 'LK']] }
const NOTATION = createCommandNotation(NOTATION_PROFILES.numpad, SCHEME)
const FIREBALL_INPUT = '236P'
const CLEAN_FIREBALL_FRAMES = `${COUNTDOWN}2 3 6+LP ${WAIT_FOR_GRADING}`
const BELOW_MINIMUM_SCORE = 'Below the minimum score'
const IGNORED_INPUT_LABEL = 'Ignored'
const RECORDED_KEY = 'KeyT'
const RECORDED_BUTTON = 'LP'
const PRESS_OFFSET_MS = 5
const RELEASE_OFFSET_MS = 4
const NEUTRAL_FRAME = '5'
const PRESS_LP_FRAME = '5+LP'
const RELEASE_LP_FRAME = '5-LP'
const FORWARD_DASH_INPUT = '66'
const TAP_FORWARD_AGAIN_CUE = 'Tap 6 again.'
const SAMPLE_INTERVAL_MS = 16
const SHORT_TIMEOUT_SECONDS = 1
const SHORT_TIMEOUT_FRAME_LIMIT = SHORT_TIMEOUT_SECONDS * DEFAULT_FRAMES_PER_SECOND + 1
const RELEASE_BEFORE_REPRESS_MS = 37
const SHORT_RELEASE_DURATION_MS = 1
const REPRESS_AT_MS = RELEASE_BEFORE_REPRESS_MS + SHORT_RELEASE_DURATION_MS
const FINAL_DIRECTION_RELEASE_MS = 90
const PUNCH_PRESS_MS = 60
const PUNCH_RELEASE_MS = 100

function createExercise(input: string): InputExercise {
  return { id: 'test', name: 'Test', input }
}

function startDrill(input: string, search: DrillSearch = {}, exercise: Partial<InputExercise> = {}, game: Partial<DrillGame> = {}, seed?: number) {
  const options = resolveDrillOptions({ reps: 1, ...search }, resolveTrainerSettings(undefined, {}), {})
  const started = startTestDrill({ exercise: { ...createExercise(input), ...exercise }, scheme: SCHEME, game: { inputReader: TEST_INPUT_READER, ...game }, options, seed })
  return {
    ...started,
    getLiveHint(frames: string) {
      started.run(frames)
      return started.getLiveHint()
    },
  }
}

function startRecordedDrill(search?: DrillSearch) {
  const { session } = startDrill(RECORDED_BUTTON, search)
  const recorder = createInputRecorder()
  let frame = 0
  const step = () => session.step(recorder.sample((frame += 1) * FRAME_MILLISECONDS))
  const getTimeMs = (offsetMs: number) => frame * FRAME_MILLISECONDS + offsetMs
  const recorded = {
    session,
    step,
    stepTo(targetFrame: number) {
      while (frame < targetFrame) step()
    },
    stepUntilListening() {
      while (session.getSnapshot().phase !== INPUT_EXERCISE_PHASE.LISTENING) step()
      return frame
    },
    stepUntilAttempt() {
      while (session.getSnapshot().attempts.length === 0) step()
      return session.getSnapshot().attempts[0]!.result.tick
    },
    press(timeMs = getTimeMs(PRESS_OFFSET_MS)) {
      recorder.press(RECORDED_KEY, [{ input: RECORDED_BUTTON, inputKind: INPUT_EDGE_KIND.BUTTON }], timeMs, INPUT_EDGE_SOURCE.EVENT)
    },
    release(timeMs = getTimeMs(RELEASE_OFFSET_MS)) {
      recorder.release(RECORDED_KEY, timeMs, INPUT_EDGE_SOURCE.EVENT)
      step()
      return timeMs
    },
  }
  recorded.stepUntilListening()
  return { ...recorded, listeningAtMs: getTimeMs(0) }
}

function startTimedDrill(goal: string, search?: DrillSearch) {
  const { session, run, getReview } = startDrill(goal, search)
  run(COUNTDOWN)
  const recorder = createInputRecorder()
  return {
    getReview,
    press(input: string, inputKind: InputEdge['inputKind'], timeMs: number) {
      recorder.press(input, [{ input, inputKind }], timeMs, INPUT_EDGE_SOURCE.EVENT)
    },
    release(input: string, timeMs: number) {
      recorder.release(input, timeMs, INPUT_EDGE_SOURCE.EVENT)
    },
    finish(maxFrames: number) {
      for (let frame = 1; frame <= maxFrames && !session.isFinished(); frame += 1) session.step(recorder.sample(frame * SAMPLE_INTERVAL_MS))
      return session.getSnapshot().attempts[0]?.result
    },
  }
}

function getFirstBar({ times, holds, runs }: DrillAttempt) {
  return getRawInputTimeline({ attempt: times, holds, runs, addsInputDelay: false }).sources[0]?.bars[0]
}

describe('createDrill', () => {
  it('runs an exercise from countdown to completion', () => {
    const { session, run } = startDrill('236P', { reps: 2 })
    expect(session.getSnapshot()).toMatchObject({ phase: INPUT_EXERCISE_PHASE.COUNTDOWN, attempts: [] })
    expect(run('5*20').timeLeft?.remainingFrames).toBeLessThan(60)
    expect(run('5*50 2 3').phase).toBe(INPUT_EXERCISE_PHASE.READING)
    expect(run(`6+LP ${WAIT_FOR_GRADING}`)).toMatchObject({ phase: INPUT_EXERCISE_PHASE.FEEDBACK, successes: 1, streak: 1, attempts: [{ result: { success: true, frames: 3 } }] })
    expect(session.isFinished()).toBe(false)
    run(`5-LP 5*124 2 3 6+LP ${WAIT_FOR_GRADING}`)
    expect(session.isFinished()).toBe(true)
  })

  it('ends the run and keeps partial results when stopped early', () => {
    const shortPauseSeconds = 0.5
    const framesUntilNextAttempt = 45
    const { session, run } = startDrill(FIREBALL_INPUT, { reps: 3, pause: shortPauseSeconds })
    run(`${COUNTDOWN}2 3 6+LP ${RELEASE_LP_FRAME} ${NEUTRAL_FRAME}*${framesUntilNextAttempt} 2`)
    session.stop()
    expect(session.isFinished()).toBe(true)
    const stopped = session.getSnapshot()
    expect(stopped).toMatchObject({ phase: INPUT_EXERCISE_PHASE.COMPLETE, side: DRILL_SIDE.P1, timeLeft: undefined, report: undefined, successes: 1, streak: 1 })
    expect(stopped.attempts).toHaveLength(1)
    expect(stopped.endedAttempt).toBe(stopped.attempts[0])
    expect(stopped.attemptRuns, 'aborted live input is not kept as the settled attempt').toEqual(stopped.attempts[0]!.runs)
  })

  it('counts down the time for each move', () => {
    const chain = startDrill('LP > MP', { timeout: 1 })
    expect(chain.run(`${COUNTDOWN}5*20`).timeLeft).toEqual({ frames: 60, remainingFrames: 40 })
    expect(chain.run('5+LP').timeLeft?.remainingFrames, 'the first move is done').toBe(60)
    expect(chain.run('5-LP*59').timeLeft?.remainingFrames).toBe(1)
    expect(chain.run('5')).toMatchObject({ timeLeft: undefined, attempts: [{ result: { reason: 'timeout-incomplete' } }] })
  })

  it('counts down in the time of the player when there is input delay', () => {
    const { session, run } = startDrill('LP > MP', { timeout: 1, delay: 2 })
    const { timeLeft: countdown } = session.getSnapshot()
    expect(countdown).toEqual({ frames: 60, remainingFrames: 60 })
    expect(run(`${COUNTDOWN}5*20`).timeLeft).toEqual({ frames: 60, remainingFrames: 40 })
    expect(run('5+LP 5-LP 5').timeLeft, 'the second move also starts when the button is pressed').toEqual({ frames: 60, remainingFrames: 58 })
  })

  it('runs each session on the side it was started with, so a retry can switch sides', () => {
    const { drill, run } = startDrill(FIREBALL_INPUT, { side: DRILL_SIDE.P1 })
    expect(run(CLEAN_FIREBALL_FRAMES)).toMatchObject({ side: DRILL_SIDE.P1, attempts: [{ result: { success: true } }] })
    const enterOnScreen = (side: DrillSide, facing: SignFacing) => {
      const session = drill.createSession({ side })
      const toInput = createFrameInputSource()
      for (const frame of parseFrames(CLEAN_FIREBALL_FRAMES)) session.step(toInput(frame, facing))
      return session.getSnapshot()
    }
    const { facing: playerOneFacing } = DRILL_SIDES[DRILL_SIDE.P1]
    const { facing: playerTwoFacing } = DRILL_SIDES[DRILL_SIDE.P2]
    expect(enterOnScreen(DRILL_SIDE.P2, playerTwoFacing)).toMatchObject({ side: DRILL_SIDE.P2, attempts: [{ result: { success: true } }] })
    expect(enterOnScreen(DRILL_SIDE.P2, playerOneFacing), 'the same keys face the other way').toMatchObject({ side: DRILL_SIDE.P2, attempts: [{ result: { success: false } }] })
  })

  it('keeps the same snapshot while nothing changes', () => {
    const { session, run } = startDrill('LP', { reps: 2 })
    const feedback = run(`${COUNTDOWN}5+LP 5-LP ${WAIT_FOR_GRADING}`)
    expect(feedback.phase).toBe(INPUT_EXERCISE_PHASE.FEEDBACK)
    expect(run('5')).toBe(feedback)
    expect(session.getSnapshot()).toBe(feedback)
  })

  it('draws random pauses inclusively across the range with a fixed countdown and no extra wait on the first or last rep', () => {
    const measurePauses = (search: DrillSearch, seed?: number) => {
      const { session, run } = startDrill('LP', { delay: 0, ...search }, {}, {}, seed)
      const expectedCountdown = session.getSnapshot().timeLeft?.frames
      const measureCountdown = () => {
        let frames = 0
        for (let current = session.getSnapshot(); current.phase !== INPUT_EXERCISE_PHASE.LISTENING; current = run(NEUTRAL_FRAME)) {
          expect(current.phase).toBe(INPUT_EXERCISE_PHASE.COUNTDOWN)
          expect(current.timeLeft?.frames).toBe(expectedCountdown)
          frames += 1
        }
        return frames
      }

      run(NEUTRAL_FRAME)
      const openingCountdown = measureCountdown()
      const pauses: { feedback: number; countdown: number }[] = []
      while (!session.isFinished()) {
        const attemptCount = session.getSnapshot().attempts.length
        run(`${PRESS_LP_FRAME} ${RELEASE_LP_FRAME}`)
        while (session.getSnapshot().phase !== INPUT_EXERCISE_PHASE.CLOSING && session.getSnapshot().attempts.length === attemptCount) run(NEUTRAL_FRAME)
        let closing = 0
        let previousRemaining = session.getSnapshot().timeLeft?.remainingFrames
        expect(previousRemaining).toBeDefined()
        for (let current = session.getSnapshot(); current.phase === INPUT_EXERCISE_PHASE.CLOSING; current = run(NEUTRAL_FRAME)) {
          if (closing > 0) expect(current.timeLeft?.remainingFrames).toBe(Math.max(0, previousRemaining! - 1))
          previousRemaining = current.timeLeft?.remainingFrames
          closing += 1
        }
        if (session.isFinished()) break
        expect(session.getSnapshot().phase).toBe(INPUT_EXERCISE_PHASE.FEEDBACK)
        let feedback = 0
        for (let current = session.getSnapshot(); current.phase === INPUT_EXERCISE_PHASE.FEEDBACK; current = run(NEUTRAL_FRAME)) {
          expect(current.timeLeft).toBeUndefined()
          feedback += 1
        }
        pauses.push({ feedback: closing + feedback, countdown: measureCountdown() })
      }
      expect(session.getSnapshot().phase).toBe(INPUT_EXERCISE_PHASE.COMPLETE)
      return { openingCountdown, pauses }
    }

    const seedCount = 30
    const shortRange = { reps: 4, pause: 0.5, pauseMax: 0.6 }
    const shortCountdownFrames = 15
    const feedbackFrames = new Set<number>()
    for (let seed = 1; seed <= seedCount; seed += 1) {
      const { openingCountdown, pauses } = measurePauses(shortRange, seed)
      expect(openingCountdown).toBe(shortCountdownFrames)
      expect(pauses.map(({ countdown }) => countdown)).toEqual(Array(shortRange.reps - 1).fill(shortCountdownFrames))
      for (const { feedback } of pauses) feedbackFrames.add(feedback)
    }
    expect(Math.min(...feedbackFrames), 'minimum endpoint is reachable').toBe(15)
    expect(Math.max(...feedbackFrames), 'maximum endpoint is reachable').toBe(21)

    const fixedPause = { reps: 3, pause: 1 }
    const fixedPauseSeed = 9
    const fixedCountdownFrames = 30
    const fixedAttemptPause = { feedback: 30, countdown: fixedCountdownFrames }
    for (const fixed of [fixedPause, { ...fixedPause, pauseMax: fixedPause.pause }]) {
      expect(measurePauses(fixed, fixedPauseSeed)).toEqual({
        openingCountdown: fixedCountdownFrames,
        pauses: Array(fixedPause.reps - 1).fill(fixedAttemptPause),
      })
    }

    const wideRange = { reps: 6, pause: 1, pauseMax: 4 }
    const repeatSeed = 42
    const freshRunCount = 4
    expect(measurePauses(wideRange, repeatSeed)).toEqual(measurePauses(wideRange, repeatSeed))
    const freshRuns = Array.from({ length: freshRunCount }, () => JSON.stringify(measurePauses(wideRange)))
    expect(new Set(freshRuns).size).toBeGreaterThan(1)
  })

  it('keeps “Go!” timing and input boundaries accurate across random pauses with input delay', () => {
    const delay = 3
    const randomPause = { pause: 1, pauseMax: 2 }
    const seed = 7
    const settleFrames = 16
    const onGoOffset = 0
    const beforeGoOffset = -1

    const runWithRep2PressOffset = (offsetFromGo: number, search: DrillSearch) => {
      const { session, run } = startDrill('LP', { reps: 2, ...search }, {}, {}, seed)
      let tick = 0
      const step = (frame = NEUTRAL_FRAME) => {
        tick += 1
        run(frame)
      }
      while (session.getSnapshot().phase !== INPUT_EXERCISE_PHASE.LISTENING) step()
      step(PRESS_LP_FRAME)
      step(RELEASE_LP_FRAME)
      while (session.getSnapshot().phase !== INPUT_EXERCISE_PHASE.CLOSING && session.getSnapshot().attempts.length < 1) step()
      const settledTick = tick
      while (session.getSnapshot().attempts.length < 1) step()

      step(PRESS_LP_FRAME)
      step(RELEASE_LP_FRAME)
      const isPressDue = () => {
        const { phase, timeLeft } = session.getSnapshot()
        return phase === INPUT_EXERCISE_PHASE.COUNTDOWN && timeLeft?.remainingFrames === 1 - offsetFromGo
      }
      while (!isPressDue()) step()
      step(PRESS_LP_FRAME)
      const goTick = tick - offsetFromGo
      step(RELEASE_LP_FRAME)
      for (let extra = 0; extra < delay + settleFrames; extra += 1) step()
      return { pauseFrames: goTick - settledTick, goTick, attempts: session.getSnapshot().attempts }
    }

    const fixedPause = randomPause.pause
    expect(runWithRep2PressOffset(onGoOffset, { pause: fixedPause, delay }).pauseFrames).toBe(fixedPause * DEFAULT_FRAMES_PER_SECOND)
    const onGo = runWithRep2PressOffset(onGoOffset, { ...randomPause, delay })
    expect(onGo.pauseFrames).toBe(runWithRep2PressOffset(onGoOffset, { ...randomPause, delay: 0 }).pauseFrames)
    expect(onGo.attempts).toHaveLength(2)
    expect(onGo.attempts[1]?.result).toMatchObject({ success: true, tick: onGo.goTick + delay })

    const beforeGo = runWithRep2PressOffset(beforeGoOffset, { ...randomPause, delay })
    expect(beforeGo.attempts, 'an input on the last frame before “Go!” must not complete rep 2').toHaveLength(1)
  })

  it('records a release after stop within the limit and stops waiting at the limit if still held', () => {
    const runStopped = (releaseAfterMoveFrames?: number) => {
      const { session, stepTo, stepUntilAttempt, press, release } = startRecordedDrill({ reps: 2 })
      press()
      const moveTick = stepUntilAttempt()
      session.stop()
      expect([session.isFinished(), session.isRecording()]).toEqual([true, true])
      if (releaseAfterMoveFrames !== undefined) {
        stepTo(moveTick + releaseAfterMoveFrames - 1)
        return { session, releasedAt: release() }
      }
      stepTo(moveTick + PRESS_RECORDING_LIMIT_FRAMES + 1)
      return { session, releasedAt: undefined }
    }

    const released = runStopped(5)
    expect(released.session.isRecording(), 'more inputs can follow').toBe(true)
    expect(released.session.getSnapshot().attempts, 'no new attempt starts').toHaveLength(1)
    expect(released.session.getSnapshot().attempts[0]?.holds.at(-1)?.endMs).toBe(released.releasedAt)
    expect(getPresses(released.session.getSnapshot().attempts)).toHaveLength(1)

    const held = runStopped()
    expect(held.session.isRecording()).toBe(false)
    expect(held.session.getSnapshot().attempts, 'no new attempt starts').toHaveLength(1)
    const attempt = held.session.getSnapshot().attempts[0]!
    expect(attempt.holds.at(-1)?.endMs).toBeUndefined()
    expect(getPresses(held.session.getSnapshot().attempts)).toEqual([])
    expect(getFirstBar(attempt)?.isHeldPastLimit).toBe(true)
  })

  it('grades the button the reader chose when both were pressed', () => {
    const { run, getFeedback } = startDrill('[4]6P', { buttons: ['LP'] })
    expect(run(`${COUNTDOWN}4*45 6+LP+MP ${WAIT_FOR_GRADING}`).attempts[0]?.result).toMatchObject({
      success: false, reason: 'input-not-completed', usedInputId: 'MP',
    })
    expect(getFeedback()).toMatchObject({ reason: 'The move came out with MP. This drill counts only LP.', cue: 'Use LP.' })
  })

  it('counts down the time to start the input', () => {
    const { run } = startDrill('236P')
    const { phase, timeLeft } = run(`${COUNTDOWN}5*20`)
    expect(phase).toBe(INPUT_EXERCISE_PHASE.LISTENING)
    expect(timeLeft?.frames).toBe(300)
    const { remainingFrames } = timeLeft!
    expect(run(`5*${remainingFrames - 1}`).timeLeft?.remainingFrames).toBe(1)
    expect(run('5')).toMatchObject({ timeLeft: undefined, attempts: [{ result: { reason: 'timeout-no-input' } }] })
  })

  it('uses the timeout and the pause of the options', () => {
    const { run } = startDrill('236P', { reps: 3, timeout: 0.5, pause: 1 })
    expect(run('5*30').phase).toBe(INPUT_EXERCISE_PHASE.COUNTDOWN)
    expect(run('5').phase).toBe(INPUT_EXERCISE_PHASE.LISTENING)
    expect(run('5*28')).toMatchObject({ phase: INPUT_EXERCISE_PHASE.LISTENING, attempts: [] })
    expect(run('5')).toMatchObject({ phase: INPUT_EXERCISE_PHASE.FEEDBACK, attempts: [{ result: { reason: 'timeout-no-input' } }] })
    expect(run('5*59').phase).toBe(INPUT_EXERCISE_PHASE.COUNTDOWN)
    expect(run('5').phase).toBe(INPUT_EXERCISE_PHASE.LISTENING)
  })

  it('fails a move that needed a second try when its score is below the minimum', () => {
    const start = (search: DrillSearch) => {
      const { run, getReview } = startDrill('236P', { reps: 2, ...search })
      const { successes, streak } = run(`${COUNTDOWN}2 3 5*20 2 3 6+LP ${WAIT_FOR_GRADING}`)
      return { successes, streak, ...getReview() }
    }
    const tries = ['Try 1: The motion was missing 6. Include 6.', 'Try 2 worked: 3 frames']
    expect(start({ minScore: 90 })).toMatchObject({
      successes: 0,
      streak: 0,
      badge: { tone: FEEDBACK_TONE.FAILURE, title: BELOW_MINIMUM_SCORE, reason: '236P scored 80. It took 2 tries.' },
      details: tries,
    })
    expect(start({ minScore: 80 })).toMatchObject({
      successes: 1,
      streak: 1,
      badge: { tone: FEEDBACK_TONE.WARNING, title: 'Good', reason: 'It took 2 tries.' },
      details: tries,
    })
  })

  it('counts only inputs made from “Go!” on, whatever the input delay', () => {
    const start = (frames: string) => startDrill('LP', { delay: 2 }).run(frames)
    expect(start('5*60').phase).toBe(INPUT_EXERCISE_PHASE.COUNTDOWN)
    expect(start('5*61')).toMatchObject({ phase: INPUT_EXERCISE_PHASE.LISTENING, timeLeft: { frames: 300, remainingFrames: 299 } })
    expect(start(`5*58 5+LP*2 5-LP ${WAIT_FOR_GRADING}`), 'pressed too soon').toMatchObject({ phase: INPUT_EXERCISE_PHASE.LISTENING, attempts: [] })
    expect(start('5*58 5+LP 5*20'), 'pressed too soon and held').toMatchObject({ phase: INPUT_EXERCISE_PHASE.LISTENING, attempts: [] })
    expect(start(`${COUNTDOWN}5+LP ${WAIT_FOR_GRADING}`).attempts, 'pressed on “Go!”').toMatchObject([{ result: { success: true, tick: 63, frames: 1 } }])
    const { run } = startDrill('236P', { delay: 2 })
    expect(run('5*58 2 3 6+LP 5-LP 5*20').attempts, 'a motion begun too soon').not.toMatchObject([{ result: { success: true } }])
  })

  it('keeps the inputs of each attempt', () => {
    const { run } = startDrill('236P')
    const [attempt] = run(`${COUNTDOWN}2 3*2 6+LP 5-LP ${WAIT_FOR_GRADING}`).attempts
    expect(attempt?.runs.map(({ frames, held }) => ({ frames, held }))).toEqual([{ frames: 1, held: [] }, { frames: 2, held: [] }, { frames: 1, held: ['LP'] }])
  })

  it('sees a 4 ms diagonal only when the game reads it', () => {
    const diagonalDurationMs = 4
    const sampledDiagonalAtMs = 46
    const unseenDiagonalAtMs = 38
    const gradingFrameLimit = 30
    const enter = (rightMs: number) => {
      const { press, release, finish, getReview } = startTimedDrill(FIREBALL_INPUT)
      press(STICK_CONTROL.DOWN, INPUT_EDGE_KIND.CONTROL, PRESS_OFFSET_MS)
      press(STICK_CONTROL.RIGHT, INPUT_EDGE_KIND.CONTROL, rightMs)
      release(STICK_CONTROL.DOWN, rightMs + diagonalDurationMs)
      press(RECORDED_BUTTON, INPUT_EDGE_KIND.BUTTON, PUNCH_PRESS_MS)
      release(RECORDED_BUTTON, PUNCH_RELEASE_MS)
      release(STICK_CONTROL.RIGHT, PUNCH_RELEASE_MS)
      return { result: finish(gradingFrameLimit), review: getReview() }
    }
    expect(enter(sampledDiagonalAtMs).result).toMatchObject({ success: true, report: { unseenInputs: [] } })
    const missed = enter(unseenDiagonalAtMs)
    expect(missed.result).toMatchObject({ success: false })
    expect(missed.review).toMatchObject({
      badge: { reason: `You held 3 for only ${diagonalDurationMs} ms, so the game missed it.`, cue: 'Hold 3 longer.' },
      details: [],
    })
  })

  it.each([
    { goal: FIREBALL_INPUT, first: STICK_CONTROL.DOWN, second: STICK_CONTROL.RIGHT, overlaps: false, button: true, badge: { reason: 'The motion was missing 3.' } },
    { goal: FORWARD_DASH_INPUT, first: STICK_CONTROL.RIGHT, second: STICK_CONTROL.RIGHT, overlaps: false, button: false, missedRelease: DIRECTION_STEP.FORWARD, notation: '6' },
    { goal: FORWARD_DASH_INPUT, first: STICK_CONTROL.RIGHT, second: STICK_CONTROL.LEFT, overlaps: true, button: false, badge: { cue: TAP_FORWARD_AGAIN_CUE } },
    { goal: '22P', first: STICK_CONTROL.DOWN, second: STICK_CONTROL.DOWN, overlaps: false, button: true, missedRelease: DIRECTION_STEP.DOWN, notation: '2' },
  ])('explains a 1 ms gap in $goal ($first to $second)', ({ goal, first, second, overlaps, button, badge, missedRelease, notation }) => {
    const { press, release, finish, getReview } = startTimedDrill(goal, { timeout: SHORT_TIMEOUT_SECONDS })
    press(first, INPUT_EDGE_KIND.CONTROL, PRESS_OFFSET_MS)
    if (!overlaps) release(first, RELEASE_BEFORE_REPRESS_MS)
    press(second, INPUT_EDGE_KIND.CONTROL, overlaps ? RELEASE_BEFORE_REPRESS_MS : REPRESS_AT_MS)
    release(second, overlaps ? REPRESS_AT_MS : FINAL_DIRECTION_RELEASE_MS)
    if (overlaps) release(first, FINAL_DIRECTION_RELEASE_MS)
    if (button) {
      press(RECORDED_BUTTON, INPUT_EDGE_KIND.BUTTON, PUNCH_PRESS_MS)
      release(RECORDED_BUTTON, PUNCH_RELEASE_MS)
    }
    const unseenInputs = missedRelease ? [
      { input: missedRelease, inputKind: INPUT_EDGE_KIND.CONTROL, change: BUTTON_EDGE.RELEASE, durationMs: SHORT_RELEASE_DURATION_MS },
    ] : []
    expect(finish(SHORT_TIMEOUT_FRAME_LIMIT)).toMatchObject({ success: false, report: { unseenInputs } })
    expect(getReview()).toMatchObject({
      badge: badge ?? {
        reason: `You let go of ${notation} for only ${SHORT_RELEASE_DURATION_MS} ms, so the game saw one long press.`,
        cue: `Release ${notation} slightly longer.`,
      },
      details: [],
    })
  })

  it('does not report a missed forward release when both samples are down-forward', () => {
    const downOffsetMs = 2
    const { press, release, finish, getReview } = startTimedDrill(FORWARD_DASH_INPUT, { timeout: SHORT_TIMEOUT_SECONDS })
    press(STICK_CONTROL.RIGHT, INPUT_EDGE_KIND.CONTROL, PRESS_OFFSET_MS)
    press(STICK_CONTROL.DOWN, INPUT_EDGE_KIND.CONTROL, PRESS_OFFSET_MS + downOffsetMs)
    release(STICK_CONTROL.DOWN, RELEASE_BEFORE_REPRESS_MS - downOffsetMs)
    release(STICK_CONTROL.RIGHT, RELEASE_BEFORE_REPRESS_MS)
    press(STICK_CONTROL.RIGHT, INPUT_EDGE_KIND.CONTROL, REPRESS_AT_MS)
    press(STICK_CONTROL.DOWN, INPUT_EDGE_KIND.CONTROL, REPRESS_AT_MS + downOffsetMs)
    release(STICK_CONTROL.RIGHT, FINAL_DIRECTION_RELEASE_MS)
    release(STICK_CONTROL.DOWN, FINAL_DIRECTION_RELEASE_MS)
    const result = finish(SHORT_TIMEOUT_FRAME_LIMIT)
    expect(result?.report?.unseenInputs).not.toContainEqual(expect.objectContaining({ change: BUTTON_EDGE.RELEASE }))
    expect(getReview().details).not.toContainEqual(expect.stringContaining('one long press'))
  })

  it.each([
    { gapAfterLP: false, cue: TAP_FORWARD_AGAIN_CUE },
    { gapAfterLP: true, cue: 'Release 6 slightly longer.' },
  ])('gives the cue "$cue" when a missed release preceded LP > 66', ({ gapAfterLP, cue }) => {
    const releaseBeforePunchMs = 50
    const releasePunchMs = 65
    const dashPressMs = 70
    const dashReleaseMs = 84
    const finalReleaseMs = 110
    const chainFrameLimit = 400
    const { press, release, finish, getReview } = startTimedDrill(`${RECORDED_BUTTON} > ${FORWARD_DASH_INPUT}`, { timeout: SHORT_TIMEOUT_SECONDS })
    press(STICK_CONTROL.RIGHT, INPUT_EDGE_KIND.CONTROL, PRESS_OFFSET_MS)
    release(STICK_CONTROL.RIGHT, RELEASE_BEFORE_REPRESS_MS)
    press(STICK_CONTROL.RIGHT, INPUT_EDGE_KIND.CONTROL, REPRESS_AT_MS)
    release(STICK_CONTROL.RIGHT, releaseBeforePunchMs)
    press(RECORDED_BUTTON, INPUT_EDGE_KIND.BUTTON, PUNCH_PRESS_MS)
    release(RECORDED_BUTTON, releasePunchMs)
    press(STICK_CONTROL.RIGHT, INPUT_EDGE_KIND.CONTROL, dashPressMs)
    if (gapAfterLP) {
      release(STICK_CONTROL.RIGHT, dashReleaseMs)
      press(STICK_CONTROL.RIGHT, INPUT_EDGE_KIND.CONTROL, dashReleaseMs + SHORT_RELEASE_DURATION_MS)
    }
    release(STICK_CONTROL.RIGHT, finalReleaseMs)
    const releases = finish(chainFrameLimit)?.report?.unseenInputs.filter(({ change }) => change === BUTTON_EDGE.RELEASE)
    expect(releases).toHaveLength(gapAfterLP ? 2 : 1)
    expect(getReview().badge.cue).toBe(cue)
  })

  it('explains a button tap that the game missed', () => {
    const { drill, session, run, getReview } = startDrill('LP', { timeout: 1 })
    run(COUNTDOWN)
    const recorder = createInputRecorder()
    recorder.press('KeyT', [{ input: 'LP', inputKind: INPUT_EDGE_KIND.BUTTON }], 4, INPUT_EDGE_SOURCE.EVENT)
    recorder.release('KeyT', 9, INPUT_EDGE_SOURCE.EVENT)
    session.step(recorder.sample(16))
    const missed = 'You pressed LP for only 5 ms, so the game missed it.'
    const getHint = () => getLiveFeedback(session.getSnapshot().report, { i18n: DEFAULT_I18N, drill, notation: NOTATION })
    expect(getHint()).toEqual({ tone: 'warning', title: 'Too short', reason: missed, cue: 'Press it again.' })
    for (let frame = 2; !session.isFinished(); frame += 1) session.step(recorder.sample(frame * 16))
    expect(getReview()).toMatchObject({ badge: { tone: 'failure', title: 'Time ran out', reason: missed, cue: 'Hold LP longer.' }, details: [] })
  })

  it('draws a 5-frame press to its full length without changing the result or grade', () => {
    const { session, listeningAtMs, stepTo, stepUntilAttempt, press, release } = startRecordedDrill()
    const pressLengthFrames = 5
    const pressStartMs = listeningAtMs + FRAME_MILLISECONDS * 0.5
    press(pressStartMs)
    const moveTick = stepUntilAttempt()
    expect([session.isFinished(), session.isRecording()]).toEqual([true, true])
    stepTo(moveTick + pressLengthFrames - 1)
    const pressLengthMs = pressLengthFrames * FRAME_MILLISECONDS
    const releaseMs = release(pressStartMs + pressLengthMs)
    expect(session.isRecording(), 'more inputs can follow').toBe(true)
    const attempt = session.getSnapshot().attempts[0]!
    expect(attempt.result).toMatchObject({ success: true, frames: 1, report: { grade: 'perfect' } })
    expect(attempt.holds).toMatchObject([{ sourceId: RECORDED_KEY, startMs: pressStartMs, endMs: releaseMs }])
    const bar = getFirstBar(attempt)
    expect(bar?.length).toBeCloseTo(pressLengthFrames)
    expect(bar?.afterLength).toBeCloseTo(4.5)
    expect(bar?.isHeldPastLimit).toBe(false)
    expect(getPresses([attempt])).toMatchObject([{ sourceId: RECORDED_KEY, durationMs: expect.closeTo(pressLengthMs) }])
  })

  it('closes the recording on the last allowed frame and excludes a release one frame later', () => {
    const releaseAtOffset = (afterMoveFrames: number) => {
      const { session, stepTo, stepUntilAttempt, press, release } = startRecordedDrill()
      press()
      stepTo(stepUntilAttempt() + afterMoveFrames - 1)
      const awaitingBefore = session.isRecording()
      release()
      const attempt = session.getSnapshot().attempts[0]!
      return { awaitingBefore, awaitingAfter: session.isRecording(), bar: getFirstBar(attempt), presses: getPresses([attempt]) }
    }

    const onLastFrame = releaseAtOffset(PRESS_RECORDING_LIMIT_FRAMES)
    expect([onLastFrame.awaitingBefore, onLastFrame.awaitingAfter]).toEqual([true, false])
    expect(onLastFrame.bar?.isHeldPastLimit).toBe(false)
    expect(onLastFrame.bar?.durationMs).toBeGreaterThan(0)
    expect(onLastFrame.presses).toHaveLength(1)

    const oneFrameLater = releaseAtOffset(PRESS_RECORDING_LIMIT_FRAMES + 1)
    expect([oneFrameLater.awaitingBefore, oneFrameLater.awaitingAfter]).toEqual([false, false])
    expect(oneFrameLater.bar?.isHeldPastLimit).toBe(true)
    expect(oneFrameLater.bar?.durationMs).toBeUndefined()
    expect(oneFrameLater.presses).toEqual([])
  })

  it('starts the next attempt on time while a button is still held and closes the first recording cleanly', () => {
    const runOverlap = (releaseAfterFirstMove: number) => {
      const { session, step, stepTo, stepUntilListening, stepUntilAttempt, press, release } = startRecordedDrill({ reps: 2, pause: 0.5 })
      press()
      const releaseFrame = stepUntilAttempt() + releaseAfterFirstMove
      const secondOpenedAt = stepUntilListening()
      expect(secondOpenedAt, 'the button is still held').toBeLessThan(releaseFrame)
      stepTo(releaseFrame - 1)
      release()
      press()
      step()
      release()
      while (!session.isFinished() || session.isRecording()) step()
      return { secondOpenedAt, attempts: session.getSnapshot().attempts }
    }

    const releasedInTime = runOverlap(50)
    expect(releasedInTime.attempts.map(({ result }) => result.success)).toEqual([true, true])
    expect(getPresses(releasedInTime.attempts)).toHaveLength(2)
    expect(getFirstBar(releasedInTime.attempts[0]!)?.isHeldPastLimit).toBe(false)

    const heldPastLimit = runOverlap(PRESS_RECORDING_LIMIT_FRAMES + 5)
    expect(heldPastLimit.secondOpenedAt).toBe(releasedInTime.secondOpenedAt)
    expect(heldPastLimit.attempts.map(({ result }) => result.success)).toEqual([true, true])
    expect(getPresses(heldPastLimit.attempts), 'only attempt 2 enters averages').toHaveLength(1)
    expect(getFirstBar(heldPastLimit.attempts[0]!)?.isHeldPastLimit).toBe(true)
  })

  it('shows only the inputs of one attempt', () => {
    const { session, run } = startDrill('236P', { reps: 2 })
    const getFrames = () => session.getSnapshot().attemptRuns.map(({ frames, held }) => [frames, ...held])
    run('5*20 5+MK*5 5-MK*35')
    expect(getFrames(), 'nothing from the countdown').toEqual([])
    run('2 3*2')
    expect(getFrames()).toEqual([[1], [2]])
    run('6+LP')
    expect(getFrames()).toEqual([[1], [2], [1, 'LP']])
    run('6 5-LP 5+MK*3 5-MK*116')
    expect(getFrames(), 'the last input to its end, and what came after it').toEqual([[1], [2], [2, 'LP'], [1], [3, 'MK']])
    run('2')
    expect(getFrames()).toEqual([[1]])
  })

  it('keeps every input row of a long attempt and switches input history per selected attempt', () => {
    const { session, run } = startDrill(FIREBALL_INPUT, { reps: 3, pause: PAUSE_SECONDS.MIN })
    expect(getAttemptHistory(session.getSnapshot(), undefined)).toEqual({ runs: [], attemptNumber: undefined })

    const shortCountdownFrames = 15
    const directionPairs = 7
    const shortCountdown = `${NEUTRAL_FRAME}*${shortCountdownFrames} `
    const repeatedDirections = `2 ${NEUTRAL_FRAME} `.repeat(directionPairs)
    run(`${shortCountdown}${repeatedDirections}`)
    const liveFirst = getAttemptHistory(session.getSnapshot(), undefined)
    expect(liveFirst.attemptNumber).toBe(1)
    expect(liveFirst.runs).toHaveLength(directionPairs * 2)

    run(`2 3 6+LP 5-LP ${WAIT_FOR_GRADING}`)
    const afterFirst = session.getSnapshot()
    expect(afterFirst.attempts).toHaveLength(1)
    expect(afterFirst.attempts[0]!.runs).toHaveLength(17)
    expect(afterFirst.attemptRuns).toEqual(afterFirst.attempts[0]!.runs)
    expect(getAttemptHistory(afterFirst, undefined)).toEqual({ runs: afterFirst.attemptRuns, attemptNumber: 1 })

    run('5*25 2')
    const liveSecond = getAttemptHistory(session.getSnapshot(), undefined)
    expect(liveSecond.attemptNumber).toBe(2)
    expect(liveSecond.runs).toHaveLength(2)

    run('5+LP 5-LP 5*50 2')
    const duringThird = session.getSnapshot()
    expect(duringThird.attempts).toHaveLength(2)
    expect(getAttemptHistory(duringThird, undefined)).toEqual({ runs: duringThird.attemptRuns, attemptNumber: 3 })
    expect(getAttemptHistory(duringThird, duringThird.attempts[0]!.result)).toEqual({
      runs: duringThird.attempts[0]!.runs,
      attemptNumber: 1,
    })
    expect(getAttemptHistory(duringThird, duringThird.attempts[1]!.result), 'the latest ended attempt while the next one is open').toEqual({
      runs: duringThird.attempts[1]!.runs,
      attemptNumber: 2,
    })

    run(`3 6+LP 5-LP ${WAIT_FOR_GRADING}`)
    const finished = session.getSnapshot()
    expect(finished.attempts).toHaveLength(3)
    expect(getAttemptHistory(finished, undefined)).toEqual({ runs: finished.attemptRuns, attemptNumber: 3 })
    expect(getAttemptHistory(finished, finished.attempts[0]!.result)).toEqual({
      runs: finished.attempts[0]!.runs,
      attemptNumber: 1,
    })
    expect(getAttemptHistory(finished, finished.attempts[2]!.result)).toEqual({
      runs: finished.attemptRuns,
      attemptNumber: 3,
    })
  })

  it.each([
    ['ends on the last input without adding trailing neutral after release', '6+LP 6*3 5-LP 5*20', [[4, 'LP']]],
    ['keeps neutral before a later press without adding trailing neutral after it', '6+LP 5-LP 5*4 5+MP 5-MP 5*20', [[1, 'LP'], [5], [1, 'MP']]],
    ['keeps counting while the button is held', '6+LP 6*3', [[4, 'LP']]],
    ['stops at the recording limit for a button held past it', `6+LP 6*${PRESS_RECORDING_LIMIT_FRAMES} 5-LP ${WAIT_FOR_GRADING}`, [[PRESS_RECORDING_LIMIT_FRAMES + 1, 'LP']]],
  ])('%s in the input history', (_, frames, inputs) => {
    const { session, run } = startDrill(FIREBALL_INPUT)
    run(`${COUNTDOWN}2 3 ${frames}`)
    const { runs } = getAttemptHistory(session.getSnapshot(), undefined)
    expect(runs.slice(2).map(({ frames: count, held }) => [count, ...held])).toEqual(inputs)
  })

  it('counts the last input until its buttons are let go, for up to 1 second after the move', () => {
    const enter = (lastInput: string, search?: DrillSearch) => {
      const { session, run } = startDrill(FIREBALL_INPUT, search)
      const { attempts, attemptRuns } = run(`${COUNTDOWN}2 3 ${lastInput}`)
      expect(attempts[0]?.result).toMatchObject({ success: true, frames: 3, report: { grade: INPUT_GRADE.PERFECT } })
      const getPressFrames = (runs: InputRuns = []) => runs.filter((entry) => entry.held.length > 0).at(-1)?.frames
      return { frames: getPressFrames(attemptRuns), savedFrames: getPressFrames(attempts[0]?.runs), isRecording: session.isRecording() }
    }
    const held = { frames: 5, savedFrames: 5, isRecording: true }
    expect(enter(`6+LP 6*4 5-LP ${WAIT_FOR_GRADING}`)).toEqual(held)
    expect(enter('6+LP 6*4 6-LP 6*20'), 'only the button is let go').toEqual(held)
    expect(enter(`6+LP 6*4 5-LP ${WAIT_FOR_GRADING}`, { delay: 2 }), 'the game reads the release 2 frames later').toEqual(held)
    expect(enter(`6+LP 6*${PRESS_RECORDING_LIMIT_FRAMES - 1}`), 'counts while held').toMatchObject({ frames: PRESS_RECORDING_LIMIT_FRAMES, isRecording: true })
    const heldPastLimit = PRESS_RECORDING_LIMIT_FRAMES + 1
    const framesHeldAfterMove = 90
    expect(enter(`6+LP 6*${framesHeldAfterMove}`)).toEqual({ frames: heldPastLimit, savedFrames: heldPastLimit, isRecording: false })
  })

  it('keeps counting a held button after the direction is let go', () => {
    const { session, run } = startDrill(FIREBALL_INPUT)
    const getInputs = () => session.getSnapshot().attemptRuns.slice(2).map(({ frames, direction, held }) => [frames, direction.horizontal ?? 0, ...held])
    run(`${COUNTDOWN}2 3 6+LP 6*3 5*20`)
    expect(getInputs(), 'the button is still down').toEqual([[4, 1, 'LP'], [20, 0, 'LP']])
    run('4*5 5-LP 5*40')
    expect(getInputs()).toEqual([[4, 1, 'LP'], [20, 0, 'LP'], [5, -1, 'LP']])
    expect(session.getSnapshot().attempts[0]?.runs.slice(2).map(({ frames }) => frames)).toEqual([4, 20, 5])
    expect(session.isRecording()).toBe(false)
  })

  it('grades an attempt once, after the last extra button', () => {
    const { session, run, getFeedback } = startDrill(FIREBALL_INPUT, { reps: 1, minScore: 100 })
    const waiting = { phase: INPUT_EXERCISE_PHASE.CLOSING, attempts: [], successes: 0 }
    expect(run(`${COUNTDOWN}2 3 6+LP 5-LP 5*2`)).toMatchObject(waiting)
    expect(run('5+MP 5-MP 5*13')).toMatchObject(waiting)
    run(NEUTRAL_FRAME)
    expect(session.getSnapshot()).toMatchObject({ successes: 0, streak: 0, attempts: [{ score: 80, result: { success: false, reason: ATTEMPT_END_REASON.SCORE_TOO_LOW } }] })
    expect(getFeedback()).toMatchObject({ tone: FEEDBACK_TONE.FAILURE, title: BELOW_MINIMUM_SCORE })
  })

  it('freezes graded input when stopped during closing and preserves the pending attempt', () => {
    const { session, run } = startDrill(FIREBALL_INPUT, { reps: 2, minScore: 100 })
    expect(run(`${COUNTDOWN}2 3 6+LP 5-LP 5*4`)).toMatchObject({ phase: INPUT_EXERCISE_PHASE.CLOSING, attempts: [] })
    session.stop()
    expect(session.getSnapshot()).toMatchObject({
      phase: INPUT_EXERCISE_PHASE.COMPLETE,
      successes: 1,
      streak: 1,
      attempts: [{ score: 100, result: { success: true, reason: ATTEMPT_END_REASON.SUCCESS } }],
    })
    run(`5+HK 5-HK ${WAIT_FOR_GRADING}`)
    expect(session.getSnapshot()).toMatchObject({
      successes: 1,
      streak: 1,
      attempts: [{ score: 100, result: { success: true, reason: ATTEMPT_END_REASON.SUCCESS } }],
    })
  })

  it('keeps the configured pause between attempts when closing runs first', () => {
    const { session, run } = startDrill('LP', { reps: 2, pause: PAUSE_SECONDS.MIN, delay: 0 }, {}, SF6)
    let tick = 0
    const step = (frame = NEUTRAL_FRAME) => {
      tick += 1
      return run(frame)
    }
    while (session.getSnapshot().phase !== INPUT_EXERCISE_PHASE.LISTENING) step()
    const moveTick = tick + 1
    step(PRESS_LP_FRAME)
    step(RELEASE_LP_FRAME)
    while (session.getSnapshot().phase !== INPUT_EXERCISE_PHASE.LISTENING) step()
    expect(tick - moveTick).toBe(PAUSE_SECONDS.MIN * DEFAULT_FRAMES_PER_SECOND + 1)
  })

  it('keeps counting extra buttons while they follow each other, for up to 1 second', () => {
    const { run } = startDrill(FIREBALL_INPUT)
    const [attempt] = run(`${COUNTDOWN}2 3 6+LP 5-LP ${'5*12 5+MP 5-MP '.repeat(6)} ${WAIT_FOR_GRADING}`).attempts
    const { tick, report } = attempt!.result
    expect(report?.extraButtons.map((press) => press.tick - tick)).toEqual([14, 28, 42, 56])
  })

  it('waits for the rest of an input whose button came too early', () => {
    const { run } = startDrill(FIREBALL_INPUT)
    expect(run(`${COUNTDOWN}2 3+LP 3*3 6 5*14`).attempts).toEqual([])
    expect(run(NEUTRAL_FRAME).attempts).toMatchObject([{ score: -4, result: { reason: ATTEMPT_END_REASON.WRONG_MOVE } }])
  })

  it.each([
    ['after the first button is let go', '6+LP 5-LP 5*2 5+MP 5*2 5-MP', [[1, 'LP'], [3], [3, 'MP']]],
    ['while the first button is held', '6+LP 6+MP 6*2 6-LP-MP', [[1, 'LP'], [3, 'LP', 'MP'], [1]]],
  ])('shows a button pressed after a correct input, %s, and downgrades the grade as an extra button', (_, frames, inputs) => {
    const { session, run, drill } = startDrill(FIREBALL_INPUT, {}, {}, { inputReader: { ...TEST_INPUT_READER, simultaneousButtonWindow: 0 } })
    run(`${COUNTDOWN}2 3 ${frames} ${NEUTRAL_FRAME}*${PRESS_RECORDING_LIMIT_FRAMES}`)
    const { attempts, attemptRuns } = session.getSnapshot()
    const [attempt] = attempts
    expect(attempts).toHaveLength(1)
    expect(attempt!.result).toMatchObject({ success: true, frames: 3, report: { grade: INPUT_GRADE.GOOD } })
    for (const runs of [attempt!.runs, attemptRuns]) expect(runs.slice(2).map(({ frames: count, held }) => [count, ...held])).toEqual(inputs)
    const { groups } = getAttemptInputs({ ignoredLabel: IGNORED_INPUT_LABEL, runs: attempt!.runs, facing: 1, goal: drill.goal, ignoredTicks: [] })
    expect(groups.at(-1)).toMatchObject({ tokens: [{ kind: 'action', id: 'MP' }] })
  })

  it('leaves the inputs of the next attempt out of the one before', () => {
    const { session, run } = startDrill(FIREBALL_INPUT, { reps: 2, pause: PAUSE_SECONDS.MIN })
    run(`${COUNTDOWN}2 3 6+LP 5-LP 5*55 2 3 6+LP 5-LP 5*70`)
    const { attempts } = session.getSnapshot()
    expect(attempts.map(({ result }) => result.success)).toEqual([true, true])
    expect(attempts.map(({ runs }) => runs.at(-1)?.held)).toEqual([['LP'], ['LP']])
    expect(attempts.map(({ runs }) => runs.filter(({ held }) => held.length > 0).length)).toEqual([1, 1])
  })

  it('counts a last input held into the next attempt without adding it there', () => {
    const { session, run } = startDrill(FIREBALL_INPUT, { reps: 2, pause: PAUSE_SECONDS.MIN })
    run(`${COUNTDOWN}2 3 6+LP 6*50`)
    expect(session.getSnapshot(), 'the second attempt is open').toMatchObject({ phase: INPUT_EXERCISE_PHASE.READING, attempts: [{ result: { success: true } }] })
    run(`5-LP 2 3 6+LP 5-LP ${WAIT_FOR_GRADING}`)
    expect(session.getSnapshot().attempts.map(({ runs }) => runs.at(-1))).toMatchObject([{ frames: 51, held: ['LP'] }, { frames: 1, held: ['LP'] }])
  })

  it('counts the last input after Stop without starting another attempt', () => {
    const { session, run } = startDrill(FIREBALL_INPUT, { reps: 2, pause: PAUSE_SECONDS.MIN })
    run(`${COUNTDOWN}2 3 6+LP 6*8`)
    session.stop()
    expect(run('6*41 5-LP')).toMatchObject({ successes: 1, streak: 1, attempts: [{ result: { success: true } }] })
    expect(session.getSnapshot().attempts[0]?.runs.at(-1)?.frames).toBe(50)
    run('5*20')
    expect(session.isRecording()).toBe(false)
  })

  it('ends with the time limit when nothing is entered', () => {
    const timeoutSeconds = 1
    const timeoutFrames = timeoutSeconds * DEFAULT_FRAMES_PER_SECOND
    const { session, run } = startDrill(RECORDED_BUTTON, { timeout: timeoutSeconds })
    run(`${COUNTDOWN}${NEUTRAL_FRAME}*${timeoutFrames + PRESS_RECORDING_LIMIT_FRAMES + 1}`)
    expect(session.getSnapshot().attempts[0]?.runs.map(({ frames }) => frames)).toEqual([timeoutFrames])
    expect(session.isRecording()).toBe(false)
  })

  it('shows neutral until the first input can arrive', () => {
    const start = (frames: string, input = '236P') => {
      const { session, run, drill } = startDrill(input, { delay: 2 })
      run(frames)
      const getRuns = () => session.getSnapshot().attemptRuns.map(({ frames: count, direction, held }) => [count, direction.horizontal ?? 0, direction.vertical ?? 0, ...held])
      return { session, run, drill, getRuns }
    }
    const held = start('1*60')
    expect(held.getRuns()).toEqual([])
    held.run('1')
    expect(held.getRuns(), 'the first frame of “Go!”').toEqual([[1, 0, 0]])
    held.run('1*2')
    expect(held.getRuns(), 'the held direction arrives on frame 3').toEqual([[2, 0, 0], [1, -1, -1]])
    held.run('1*7 2 3 6+LP 5-LP*20')
    expect(held.session.getSnapshot().attempts[0]?.runs.map(({ frames }) => frames)).toEqual([2, 10, 1, 1, 1])
    expect(start('5*70').getRuns(), 'one run while nothing is entered').toEqual([[10, 0, 0]])
    expect(start('5*59 5+LP 5-LP*10', 'LP').getRuns(), 'a tap that came too soon').toEqual([[10, 0, 0]])

    const { session, drill } = start(`5+LP*65 5-LP 5+LP ${WAIT_FOR_GRADING}`, 'LP')
    const { runs, ignoredTicks } = session.getSnapshot().attempts[0]!
    const { items } = getAttemptInputs({ ignoredLabel: IGNORED_INPUT_LABEL, runs, ignoredTicks, facing: 1, goal: drill.goal })
    expect(items.map((item) => item.kind)).toEqual(['wait', 'node', 'marker', 'wait', 'node', 'wait'])
  })

  it('reports options that make an exercise impossible', () => {
    const charge = { chargeDurations: 45 }
    expect(() => startDrill('[4]6P', { timeout: 0.7 }, charge)).toThrow('Set at least 0.8 seconds.')
    expect(() => startDrill('[4]6P', { timeout: 0.8 }, charge)).not.toThrow()
  })

  it('limits the drill to a range of stages', () => {
    const { drill } = startDrill('LP > MP > 236K', {}, { stages: { from: 1, to: 2 } })
    expect(NOTATION.formatStages(drill.goal)).toEqual(['MP', '236K'])
  })
})

describe('attempt feedback', () => {
  it('grades a success and shows its length', () => {
    const { run, getFeedback } = startDrill('236P')
    run(CLEAN_FIREBALL_FRAMES)
    expect(getFeedback()).toEqual({ tone: FEEDBACK_TONE.SUCCESS, title: 'Perfect', meta: '3 frames', reason: 'Frame-perfect! Are you sure you’re not a robot?' })
  })

  it('says which move came out and why', () => {
    const lateButtonFrames = 2
    const { run, getFeedback } = startDrill('236P', {}, {}, { inputReader: { ...TEST_INPUT_READER, lateButtonFrames } })
    run(`${COUNTDOWN}2 3 6 5*4 5+LP ${WAIT_FOR_GRADING}`)
    expect(getFeedback()).toMatchObject({ tone: 'failure', title: 'You got LP', reason: 'It came 3 frames too late for 236P.', cue: 'Press LP as you reach 6.' })
  })

  it('names the direction a motion was missing', () => {
    const { run, getFeedback } = startDrill('236P')
    run(`${COUNTDOWN}2 2+LP ${WAIT_FOR_GRADING}`)
    expect(getFeedback()).toMatchObject({ title: 'You got LP', reason: 'The motion was missing 3.', cue: 'Include 3.' })
  })

  it('warns about an ignored early press, first while the attempt runs', () => {
    const started = startDrill('MP > K', {}, { stageGaps: [undefined, { min: 10, max: 20 }] as never })
    const { run, getFeedback, drill, session } = started
    expect(started.getLiveHint(`${COUNTDOWN}5+MP 5-MP 5*6 5+LK 5-LK`)).toEqual({ tone: 'warning', title: 'Too early', reason: 'LK came 2 frames too early.', cue: 'Press it again.' })
    run(`5*2 5+LK ${WAIT_FOR_GRADING}`)
    expect(getFeedback()).toMatchObject({ tone: 'warning', reason: 'The second LK worked. The first came 2 frames too early and was ignored.', cue: 'Wait slightly before pressing LK.' })
    const [attempt] = session.getSnapshot().attempts
    const ignoredTicks = getEarlyPresses(attempt!.result.report!).map(({ tick }) => tick)
    const { items } = getAttemptInputs({ ignoredLabel: IGNORED_INPUT_LABEL, runs: attempt!.runs, facing: 1, goal: drill.goal, ignoredTicks })
    expect(items.map((item) => item.kind)).toEqual(['node', 'wait', 'node', 'marker', 'wait', 'node', 'wait'])
  })

  it('accepts a form without the diagonal at full marks when the game lists it, unless the drill asks for the full motion', () => {
    const inputMotions = { 236: { choices: ['236', '26'], forms: [{ steps: '2 3 6' }, { steps: '2 6' }] } }
    const fullMotion = { inputs: ['236'] }
    const skipDiagonal = `${COUNTDOWN}2 6+LP ${WAIT_FOR_GRADING}`
    const anyForm = startDrill('236P', {}, {}, { inputMotions })
    expect(anyForm.run(skipDiagonal)).toMatchObject({ successes: 1 })
    expect(anyForm.getFeedback()).toEqual({ tone: 'success', title: 'Perfect', meta: '2 frames' })

    const fullOnly = startDrill('236P', fullMotion, {}, { inputMotions })
    expect(fullOnly.run(skipDiagonal)).toMatchObject({ successes: 0 })
    expect(fullOnly.getFeedback()).toMatchObject({
      tone: 'failure',
      title: 'Not the required input',
      reason: 'The move came out with 26. This drill counts only 236.',
    })
    expect(startDrill(FIREBALL_INPUT, fullMotion, {}, { inputMotions }).run(`${COUNTDOWN}2 3 6+LP ${WAIT_FOR_GRADING}`)).toMatchObject({ successes: 1 })
  })

  it('names every button of an early chord', () => {
    const chord = startDrill('MP > LK+MK', {}, { stageGaps: [undefined, { min: 10, max: 20 }] as never })
    expect(chord.getLiveHint(`${COUNTDOWN}5+MP 5-MP 5*6 5+LK+MK 5-LK-MK`)).toMatchObject({ reason: 'LK+MK came 2 frames too early.', cue: 'Press it again.' })
    chord.run(`5*2 5+LK+MK ${WAIT_FOR_GRADING}`)
    expect(chord.getFeedback().reason).toBe('The second LK+MK worked. The first came 2 frames too early and was ignored.')
  })

  it('goes by the strongest button when several are pressed together', () => {
    const early = startDrill('MP > K', {}, { stageGaps: [undefined, { min: 10, max: 20 }] as never })
    expect(early.getLiveHint(`${COUNTDOWN}5+MP 5-MP 5*6 5+LK+MK 5-LK-MK`)).toMatchObject({ reason: 'MK came 2 frames too early.', cue: 'Press it again.' })
    const light = startDrill('LK')
    light.run(`${COUNTDOWN}5+LK+MK ${WAIT_FOR_GRADING}`)
    expect(light.getFeedback()).toMatchObject({ title: 'You got MK' })
    const either = startDrill('K')
    either.run(`${COUNTDOWN}5+LK+MK ${WAIT_FOR_GRADING}`)
    expect(either.getFeedback()).toMatchObject({ tone: FEEDBACK_TONE.WARNING, title: 'Good', reason: 'Extra press of LK.' })
  })

  it('places an early direction on its own frame', () => {
    const { run } = startDrill('LP > 66', {}, { stageGaps: [undefined, { min: 3, max: 20 }] as never })
    const [attempt] = run(`${COUNTDOWN}5+LP 6-LP 5 6 5 6 ${WAIT_FOR_GRADING}`).attempts
    const [press] = getEarlyPresses(attempt!.result.report!)
    expect(press).toMatchObject({ inputs: ['forward'], framesEarly: 2 })
    expect(attempt!.runs.find(({ startTick }) => startTick === press?.tick)?.held).toEqual([])
  })

  it('says that a motion was too slow', () => {
    const { run, getFeedback } = startDrill('236P')
    run(`${COUNTDOWN}2 3*12 6+LP ${WAIT_FOR_GRADING}`)
    expect(getFeedback()).toMatchObject({ title: 'You got LP', reason: 'Moving from 3 to 6 took 12 frames. The game allows 8.', cue: 'Move from 3 to 6 sooner.' })
  })

  it('explains a failed dash while there is time for another', () => {
    const dash = startDrill('66')
    expect(dash.getLiveHint(`${COUNTDOWN}6*2 5*16`)).toBeUndefined()
    expect(dash.getLiveHint('6')).toEqual({ tone: 'warning', title: 'Try again', reason: 'The taps were 18 frames apart. The game allows 14.', cue: 'Press the second tap sooner.' })
    dash.run(`5 6 ${WAIT_FOR_GRADING}`)
    expect(dash.getFeedback()).toMatchObject({ tone: 'success', title: 'Perfect' })
    const button = startDrill('236P')
    expect(button.getLiveHint(`${COUNTDOWN}2 3*12 6`), 'its button ends the attempt').toBeUndefined()
  })

  it('explains an attempt that was not finished or never began', () => {
    const unfinished = startDrill('236P')
    unfinished.run(`${COUNTDOWN}2 3 5*300`)
    expect(unfinished.getFeedback()).toMatchObject({ title: 'Time ran out', reason: 'The motion was missing 6.', cue: 'Include 6.' })
    const idle = startDrill('236P')
    const { runs, ignoredTicks } = idle.run(`${COUNTDOWN}5*301`).attempts[0]!
    expect(getAttemptInputs({ ignoredLabel: IGNORED_INPUT_LABEL, runs, ignoredTicks, facing: 1, goal: idle.drill.goal })).toEqual({ groups: [], items: [] })
    expect(idle.getFeedback()).toEqual({ tone: 'failure', title: 'No input' })
  })

  it.each([
    ['5+LP 5-LP 5+LK', 'You got LK', 'Press MP next.'],
    ['5+LP 5-LP 5+MP', 'Time ran out', 'Press LK next.'],
  ])('names the next required button in a chain after %s', (frames, title, cue) => {
    const chain = startDrill('LP > MP > LK')
    chain.run(`${COUNTDOWN}${frames} 5*310`)
    expect(chain.getFeedback()).toMatchObject({ title, cue })
  })
})

describe('getAttemptInputs', () => {
  it('turns the recorded inputs into the groups and graph of the training views', () => {
    const { run, drill } = startDrill('236P', { side: 'p1' })
    const [attempt] = run(`${COUNTDOWN}2 3*2 6+LP 5-LP ${WAIT_FOR_GRADING}`).attempts
    expect(getAttemptInputs({ ignoredLabel: IGNORED_INPUT_LABEL, runs: attempt!.runs, facing: 1, goal: drill.goal, ignoredTicks: [] })).toEqual({
      groups: [{ tokens: [{ kind: 'direction', id: '2' }, { kind: 'direction', id: '3' }, { kind: 'direction', id: '6' }, { kind: 'action', id: 'LP' }] }],
      items: [
        { kind: 'node', group: { tokens: [{ kind: 'direction', id: '2' }] } }, { kind: 'wait', frames: 1 },
        { kind: 'node', group: { tokens: [{ kind: 'direction', id: '3' }] } }, { kind: 'wait', frames: 2 },
        { kind: 'node', group: { tokens: [{ kind: 'direction', id: '6' }, { kind: 'action', id: 'LP' }] } }, { kind: 'wait', frames: 1 },
      ],
    })
  })

  it('marks an ignored direction', () => {
    const { drill, run } = startDrill('LP > 66')
    const [attempt] = run(`${COUNTDOWN}6 5 6 ${WAIT_FOR_GRADING}`).attempts
    const runs = attempt?.runs ?? run('5').attemptRuns
    const [first] = runs
    const { items } = getAttemptInputs({ ignoredLabel: IGNORED_INPUT_LABEL, runs, facing: 1, goal: drill.goal, ignoredTicks: [first!.startTick] })
    expect(items[1]).toEqual({ kind: 'marker', label: IGNORED_INPUT_LABEL })
  })

  it('shows releases when the goal is about them', () => {
    const { run, drill } = startDrill('[LP] > ]LP[', {}, { holdDurations: 5 })
    const [attempt] = run(`${COUNTDOWN}5+LP 5*7 5-LP ${WAIT_FOR_GRADING}`).attempts
    const { groups } = getAttemptInputs({ ignoredLabel: IGNORED_INPUT_LABEL, runs: attempt!.runs, facing: 1, goal: drill.goal, ignoredTicks: [] })
    expect(groups).toEqual([{ tokens: [{ kind: 'action', id: 'LP', marker: 'hold' }] }, { tokens: [{ kind: 'action', id: 'LP', marker: 'release' }] }])
  })
})

describe('feedback for each result', () => {
  const directionNotation = SF6.inputSchemes![0]!.directionNotation
  const getFeedback = (frames: string, exercise: Partial<InputExercise> = {}, search: DrillSearch = {}) => {
    const { run, drill } = startDrill(FIREBALL_INPUT, search, exercise)
    const result = run(`${COUNTDOWN}${frames}`).attempts[0]!.result
    return {
      result,
      describe: (shown = result) => getAttemptFeedback(shown, { i18n: DEFAULT_I18N, drill, notation: NOTATION, directionNotation }),
      review: (shown = result) => getAttemptReview(shown, { i18n: DEFAULT_I18N, drill, notation: NOTATION, directionNotation }),
    }
  }

  it('names a missing direction in words', () => {
    expect(getFeedback('2 3 5+LP 5*20').describe().reason).toContain('forward (6)')
  })

  it('explains a move that is not clean enough', () => {
    const { result, describe: show } = getFeedback(`2*4 3*4 6+LP ${WAIT_FOR_GRADING}`, {}, { minScore: 90 })
    expect(result.reason).toBe(ATTEMPT_END_REASON.SCORE_TOO_LOW)
    expect(show()).toMatchObject({ title: BELOW_MINIMUM_SCORE, reason: expect.stringContaining('236P scored 76.'), cue: 'Move from 3 to 6 sooner.' })
  })

  it('explains a press that came too early', () => {
    const { result, describe: show } = getFeedback('5+MP 5-MP 5+LK 5-LK 5*20', { input: 'MP > LK', stageGaps: { min: 6 }, conditions: { earlyInputs: 'fail' } })
    expect(result.reason).toBe('early-input')
    expect(show()).toMatchObject({ title: 'Too early', cue: 'Wait slightly before pressing LK.' })
  })

  it('names inputs that were too short for a frame', () => {
    const { result, review } = getFeedback('2 3 5+LP 5*20')
    const unseenInputs = [
      { input: 'LP', inputKind: INPUT_EDGE_KIND.BUTTON, change: BUTTON_EDGE.RELEASE, durationMs: 4, tick: 1 },
      { input: 'df', inputKind: INPUT_EDGE_KIND.CONTROL, durationMs: 6, tick: 1 },
    ]
    const { details } = review({ ...result, report: { ...result.report!, unseenInputs } })
    expect(details).toContain('You let go of LP for only 4 ms, so the game saw one long press.')
    expect(details.at(-1)).toMatch(/^You held .+ for only 6 ms, so the game missed it\.$/)
  })
})

describe('game exercises', () => {
  for (const game of GAMES) {
    const { id, inputReader, inputSchemes = [], inputExercises = [], notationProfile } = game
    it(`can run every exercise of ${id}`, () => {
      expect(notationProfile === undefined || isNotationProfileId(notationProfile)).toBe(true)
      if (!inputReader) {
        expect(inputExercises, 'exercises need an inputReader').toEqual([])
        return
      }
      for (const exercise of inputExercises) {
        const schemes = inputSchemes.filter((scheme) => isExerciseAvailable(exercise, scheme))
        expect(schemes.length, exercise.id).toBeGreaterThan(0)
        expect(exercise.views?.every((view) => isDrillView(view)) ?? true, exercise.id).toBe(true)
        for (const scheme of schemes) {
          const options = resolveDrillOptions({}, resolveTrainerSettings(undefined, {}), exercise)
          expect(createDrill({ exercise, scheme, game: { ...game, inputReader }, options }).createSession().getSnapshot().phase, exercise.id).toBe(INPUT_EXERCISE_PHASE.COUNTDOWN)
        }
      }
    })
  }

  it('gives the dragon punch when a fireball input contains it', () => {
    const getMove = (input: string, frames: string) => {
      const { run, getFeedback } = startDrill(input, {}, {}, SF6)
      const { result } = run(`${COUNTDOWN}${frames} 5-LP*20`).attempts[0]!
      return result.success ? input : getFeedback()
    }
    const dragonPunch = { tone: 'failure', title: 'You got 623P', reason: 'Your input also contained 236P, but 623P has priority.' }
    expect(getMove('236P', '6*5 3*2 2*4 3 6*3 6+LP')).toMatchObject(dragonPunch)
    expect(getMove('236P', '6*10 2 3 6+LP')).toMatchObject(dragonPunch)
    expect(getMove('236P', '3 2 3 6+LP'), 'the shortcut counts too').toMatchObject(dragonPunch)
    expect(getMove('236P', '2 3 6+LP')).toBe('236P')
    expect(getMove('236P', '6 5*10 2 3 6+LP'), 'the forward is too old').toBe('236P')
    expect(getMove('236P', '6 2 3 6*9 6+LP'), 'too late for 623P only').toBe('236P')
    expect(getMove('236236P', '2 3 6 2 3 6+LP')).toBe('236236P')
    expect(getMove('623LP', '6 2 3+LP')).toBe('623LP')
    expect(getMove('623PP', '6 2 3+LP+MP')).toBe('623PP')
  })

  it('ends a fireball drill on a dash, but takes no motion for one', () => {
    const getResult = (input: string, frames: string) => {
      const { run, getFeedback } = startDrill(input, {}, {}, SF6)
      run(`${COUNTDOWN}${frames} 5*20`)
      return getFeedback()
    }
    expect(getResult('236P', '6 5 6')).toMatchObject({ tone: 'failure', title: 'You got 66', reason: 'The motion was missing 2.', cue: 'Include 2.' })
    expect(getResult('214P', '4 5 4')).toMatchObject({ title: 'You got 44' })
    for (const [input, frames] of [['236236P', '2 3 6 2 3 6*3 6+LP'], ['214P', '4 2 1 4 4+LP'], ['236P', '6*30 5*12 2 3 6 6+LP']] as const) {
      expect(getResult(input, frames), input).toMatchObject({ tone: 'success' })
    }
  })

  it('draws inputs in the notation of the player', () => {
    const getShown = (exercise: Partial<InputExercise> & { input: string }, profile: NotationProfileId = 'arrows') => (
      getStageInputs(describeExercise({ ...createExercise(exercise.input), ...exercise }, SCHEME), SCHEME, createCommandNotation(NOTATION_PROFILES[profile], SCHEME))
        .map((options) => options.map(({ directions = '', tokens }) => [directions, ...tokens.map(({ id, marker }) => marker ? `${id}:${marker}` : id)].join(' ').trim()))
    )
    expect(getShown({ input: '2MK > 236P' })).toEqual([['2 MK'], ['2 3 6 P']])
    expect(getShown({ input: '2MK > 236P' }, 'numpad')).toEqual([['2 MK'], ['236 P']])
    expect(getShown({ input: '2MK > 236P' }, 'letters')).toEqual([['d MK'], ['d, df, f P']])
    expect(getShown({ input: '623P', alternatives: ['323'] })).toEqual([['6 2 3 P', '3 2 3 P']])
    expect(getShown({ input: '[4]6P' })).toEqual([['4:hold 6 P']])
    expect(getShown({ input: '[4]6P' }, 'numpad')).toEqual([['[4]6 P']])
    expect(getShown({ input: ']LP[' }, 'numpad')).toEqual([['LP:release']])
  })

  it('joins buttons that are pressed together', () => {
    const getSeparators = (input: string) => (
      getStageInputs(describeExercise(createExercise(input), SCHEME), SCHEME, NOTATION).flat()
        .map(({ tokens }) => tokens.map(({ id, separatorBefore = '' }) => `${separatorBefore}${id}`).join(''))
    )
    expect(getSeparators('P+K')).toEqual(['P+K'])
    expect(getSeparators('MP+MK')).toEqual(['MP+MK'])
    expect(getSeparators('[LP]+MP')).toEqual(['MP+LP'])
    expect(getSeparators('66MP+MK').at(-1)).toBe('MP+MK')
  })

  it('draws whole motions as icons', () => {
    const getShapes = (input: string, isJoined = false) => {
      const description = describeExercise(createExercise(input), SCHEME)
      return getStageInputs(isJoined ? joinTaps(description) : description, SCHEME, createCommandNotation(NOTATION_PROFILES.motions, SCHEME))
        .map((options) => options.map(({ motions = [], tokens }) => [...motions.map(({ shape }) => shape), ...tokens.map(({ id }) => id)].join(' ')))
    }
    expect(getShapes('2MK > 236P')).toEqual([['down MK'], ['quarter-circle P']])
    expect(getShapes('[4]6P')).toEqual([['charge-back P']])
    expect(getShapes('66'), 'a drill marks each tap').toEqual([['forward'], ['forward']])
    expect(getShapes('66', true)).toEqual([['double-forward']])
    expect(getShapes('66 > 44', true)).toEqual([['double-forward'], ['double-forward']])
    expect(getShapes('66 > 66', true)).toEqual([['double-forward'], ['double-forward']])
  })

  it('counts only the chosen inputs, and names another one that worked', () => {
    const start = (exerciseId: string, inputs?: string[]) => {
      const exercise = SF6.inputExercises!.find(({ id }) => id === exerciseId)!
      return startDrill(exercise.input, { inputs }, exercise, SF6)
    }
    const enter = (exerciseId: string, frames: string, inputs?: string[]) => {
      const { run, getFeedback } = start(exerciseId, inputs)
      const { attempts } = run(`${COUNTDOWN}${frames} ${WAIT_FOR_GRADING}`)
      return { feedback: getFeedback(), success: attempts[0]?.result.success }
    }
    const succeeds = (exerciseId: string, frames: string, inputs?: string[]) => (
      expect(enter(exerciseId, frames, inputs).success, `${frames} with ${String(inputs)}`).toBe(true)
    )
    const fails = (exerciseId: string, frames: string, inputs: string[], reason: string) => (
      expect(enter(exerciseId, frames, inputs).feedback, `${frames} with ${String(inputs)}`).toMatchObject({ tone: FEEDBACK_TONE.FAILURE, title: 'Not the required input', reason })
    )

    succeeds('dp-p', '3 2 3+LP')
    succeeds('dp-p', '6 2 3+LP', ['623'])
    succeeds('dp-p', '3 2 3+LP', ['623', '323'])
    fails('dp-p', '3 2 3+LP', ['623'], 'The move came out with 323. This drill counts only 623.')
    fails('dp-p', '6 3 6+LP', ['323', '623'], 'The move came out with 636. This drill counts only 623 or 323.')
    fails('hcb-p', '6 3 2 1 4+LP', ['6214'], 'The move came out with 63214. This drill counts only 6214.')
    succeeds('hcb-p', '6 2 1 4+LP', ['6214'])
    succeeds('qcf-p', '4 1 3 6+LP', ['4136'])
    fails('qcf-p', '4 1 3 6+LP', ['236'], 'The move came out with 4136. This drill counts only 236.')
    fails('qcf-p', '2 3 6+LP', ['4136'], 'The move came out with 236. This drill counts only 4136.')

    for (const direction of ['1', '4', '7']) succeeds('charge-back-p', `${direction}*45 6+LP`)
    succeeds('charge-back-p', '4*45 6+LP', ['[4]6'])
    fails('charge-back-p', '1*45 6+LP', ['[4]6'], 'The move came out with [1]6. This drill counts only [4]6.')
    succeeds('charge-back-p', '1*20 4*25 6+LP', ['[4]6', '[1]6'])
    succeeds('charge-down-k', '1*45 9+LK', ['[2]8', '[1]9'])
    fails('charge-down-k', '2*45 9+LK', ['[2]8', '[1]9'], 'The move came out with [2]9. This drill counts only [2]8 or [1]9.')

    succeeds('rotation-p', '6 3 2 1 4 7+LP', ['6248'])
    fails('rotation-p', '4 1 2 3 6 9+LP', ['6248'], 'The move came out with 4268. This drill counts only 6248.')
    succeeds('double-rotation-p', '6 2 4 8 6 2 4+LP', ['6248624'])
    succeeds('double-qcf-p', '2 3 6 3 2 3 6+LP', ['236236'])
    succeeds('double-qcf-p', '2 6 2 3 6+LP', ['26236'])
    succeeds('double-qcf-p', '2 3 6*12 2 3 6+LP', ['236236'])
    succeeds('double-qcb-p', '2*18 5*2 4*7 5*3 2*3 3 1*2 4+LP', ['24214'])
    fails('double-qcb-p', '2 1 4 2 1 4+LP', ['24214'], 'The move came out with 214214. This drill counts only 24214.')
    fails('hcb-p', '6 3 2 1 4+LP', ['3214'], 'The move came out with 63214. This drill counts only 3214.')
    fails('dp-p', '6 2 3 6+LP', ['626'], 'The move came out with 623. This drill counts only 626.')

    const getShownInput = (exerciseId: string, inputs?: string[]) => NOTATION.formatStages(start(exerciseId, inputs).drill.goal)
    expect(getShownInput('dp-p'), 'shows only the default').toEqual(['623P'])
    expect(getShownInput('dp-p', ['623', '323'])).toEqual(['623P / 323P'])
    expect(getShownInput('charge-back-p', ['[1]6', '[4]6'])).toEqual(['[4]6P / [1]6P'])
    expect(getShownInput('dp-p', ['999']), 'ignores inputs that the motion does not have').toEqual(['623P'])
  })

  it('grades a drive rush by the length of its parry', () => {
    const exercise = SF6.inputExercises!.find(({ id }) => id === 'drive-rush')!
    const rush = (frames: string) => {
      const { run, getFeedback } = startDrill(exercise.input, {}, exercise, SF6)
      const { attempts } = run(`${COUNTDOWN}${frames} 5-MP-MK*40`)
      return { ...getFeedback(), grade: attempts[0]?.result.report?.grade }
    }
    const shortest = 'Parry lasted 3 frames. That is the shortest possible.'
    for (const frames of ['6 5 6+MP+MK', '6*4 5*6 6+MP+MK', '6 5+MP+MK 6', '6+MP+MK 5 6', '6 5+MP+MK 5-MP-MK 6']) {
      expect(rush(frames), frames).toMatchObject({ title: 'Perfect', reason: shortest, meta: expect.any(String) })
    }
    expect(rush('5+MP+MK 6 5 6')).toMatchObject({ title: 'Near-perfect', reason: 'Parry lasted 4 frames. The shortest possible is 3.', cue: 'Cancel sooner.' })
    expect(rush('5+MP+MK*3 6 5 6').grade).toBe('good')
    expect(rush('5+MP+MK*15 6 5 6'), 'a held parry').toMatchObject({ grade: INPUT_GRADE.SLOPPY, reason: 'Parry lasted 18 frames. The shortest possible is 3.', cue: 'Cancel sooner.' })
    expect(rush('5+MP+MK 5-MP-MK*12 6 5 6'), 'the parry is over').toMatchObject({ title: 'You got MP+MK' })
    expect(rush('6 5 6 6+MP+MK'), 'the dash came out first').toMatchObject({ title: 'You got MP+MK', reason: 'It came 1 frame too late for 66MP+MK.' })
    expect(rush('5+MP+MK*3')).toMatchObject({ title: 'You got MP+MK' })
    expect(rush('5+MP 5+MK 6 5 6').grade, 'the parry starts with the second button').toBe('near-perfect')
  })

  it('explains a drive rush whose dash was late or had one tap', () => {
    const exercise = SF6.inputExercises!.find(({ id }) => id === 'drive-rush')!
    const getFeedback = (frames: string) => {
      const { run, getFeedback: read } = startDrill(exercise.input, {}, exercise, SF6)
      run(`${COUNTDOWN}${frames}`)
      return read()
    }
    expect(getFeedback('5+MP+MK 5-MP-MK*12 6 5 6 5*40')).toMatchObject({ reason: 'The last direction came 15 frames after the button. The game allows 11.', cue: 'Cancel sooner.' })
    expect(getFeedback('5+MP+MK 6 5-MP-MK*45')).toMatchObject({ cue: 'Tap 6 again.' })
  })

  it('shows the result of a drive rush without waiting for its parry', () => {
    const exercise = SF6.inputExercises!.find(({ id }) => id === 'drive-rush')!
    const { run } = startDrill(exercise.input, {}, exercise, SF6)
    expect(run(`${COUNTDOWN}6 5 6+MP+MK 5-MP-MK*16`).attempts).toHaveLength(1)
  })

  it('includes a failed dash after the parry in the attempt details', () => {
    const exercise = SF6.inputExercises!.find(({ id }) => id === 'drive-rush')!
    const { run } = startDrill(exercise.input, {}, exercise, SF6)
    const { attempts } = run(`${COUNTDOWN}5+MP+MK 6 1 6 5-MP-MK*40`)
    const [attempt] = attempts
    expect(attempt?.result.report?.analysis.missed).toContainEqual(expect.objectContaining({ check: 'double-tap-direction' }))
    expect(attempt?.result.tick).toBeGreaterThan(attempt?.result.command?.tick ?? Infinity)
    expect(attempt?.runs.filter(({ direction }) => direction.horizontal === 1)).toHaveLength(2)
  })

  it('keeps the priorities and cancel timing of the moves in a chain', () => {
    const restricted = { ...SF6, inputMoves: [{ input: '236P' }] }
    expect(startDrill('623P > LP', {}, {}, restricted).run(`${COUNTDOWN}6 2 3 6+MP 5-MP 5+LP ${WAIT_FOR_GRADING}`).attempts[0]?.result.success).toBe(true)
    const { input, cancelledMove } = SF6.inputExercises!.find(({ id }) => id === 'drive-rush')!
    expect(startDrill(`${input} > LP`, {}, { cancelledMove }, SF6).run(`${COUNTDOWN}5+MP+MK 6 5 6 5-MP-MK 5+LP ${WAIT_FOR_GRADING}`).attempts[0]?.result.success).toBe(true)
  })

  it('accepts exercise alternatives alongside the game forms', () => {
    expect(startDrill(FIREBALL_INPUT, {}, { alternatives: ['26'] }, SF6).run(`${COUNTDOWN}2 6+LP ${WAIT_FOR_GRADING}`).attempts[0]?.result.success).toBe(true)
  })

  it('says how short a charge was, however the drill asks for it', () => {
    const exercise = SF6.inputExercises!.find(({ id }) => id === 'charge-back-p')!
    const getFeedback = (frames: string, inputs?: string[]) => {
      const { run, getFeedback: read } = startDrill(exercise.input, { inputs, timeout: 1 }, exercise, SF6)
      run(`${COUNTDOWN}${frames} 5*70`)
      return read()
    }
    const tooShort = { reason: 'You held 4 for 20 frames.', cue: 'Hold 4 for at least 45 frames.' }
    expect(getFeedback('4*20', ['[4]6'])).toMatchObject(tooShort)
    expect(getFeedback('4*20', ['[4]6', '[1]6'])).toMatchObject(tooShort)
    expect(getFeedback('5*39 4*21'), 'still held when the time ran out').toMatchObject({ reason: 'You held 4 for 21 frames.', cue: 'Hold 4 for at least 45 frames.' })
  })

  it('times the charge of a later stage by its own limit', () => {
    const { drill } = startDrill('LP > [4]6P', { inputs: ['[4]6'] }, { chargeDurations: [undefined, 50] }, { inputMotions: { '[4]6': { choices: ['[4]6', '[1]6'] } } })
    expect(drill.goal.stages[1]?.directions?.steps?.[0]?.minHoldFrames).toBe(50)
  })

  it('keeps every input of a long attempt', () => {
    const { run } = startDrill('236P', { timeout: 10 })
    const { attempts } = run(`${COUNTDOWN}${'2 5 '.repeat(290)}2 3 6+LP ${WAIT_FOR_GRADING}`)
    expect(attempts[0]?.runs.length).toBeGreaterThan(580)
    expect(attempts[0]?.runs[0]?.startTick).toBe(61)
  })

  it('takes the button window from the game', () => {
    const simultaneousButtonWindow = 1
    const { drill } = startDrill('236PP', {}, {}, { inputReader: { ...TEST_INPUT_READER, simultaneousButtonWindow } })
    expect(drill.buttonWindowFrames).toBe(simultaneousButtonWindow)
  })

  it('keeps the whole-turn time limit on a chosen rotation', () => {
    const exercise = SF6.inputExercises!.find(({ id }) => id === 'rotation-p')!
    const { run } = startDrill(exercise.input, { inputs: ['6248'] }, exercise, SF6)
    const { attempts } = run(`${COUNTDOWN}6 2*20 4*20 8+LP ${WAIT_FOR_GRADING}`)
    expect(attempts[0]?.result.report?.analysis).toMatchObject({
      completed: false,
      missed: [expect.objectContaining({ check: 'turn-duration', actual: 41, allowed: 20 })],
    })
  })

  it('offers only the exercises whose buttons the scheme has', () => {
    const classic = SF6.inputSchemes!.find(({ id }) => id === 'classic')!
    expect(['236P', '236KK', 'HP+HK', '66'].map((input) => isExerciseAvailable(createExercise(input), classic))).toEqual([true, true, true, true])
    expect(['236H', 'L+H'].map((input) => isExerciseAvailable(createExercise(input), classic))).toEqual([false, false])
  })
})
