import {
  defineSystemStateKey,
  ENGINE_EVENT_TYPE,
  getButtonInput,
  getSystemState,
  isIntegerAtLeast,
  isNeutralDirection,
  isRecord,
  isSameCommand,
  NEUTRAL_INPUT,
  sameDirection,
  setSystemState,
  type CommandDefinition,
  type EngineEvent,
  type InputReaderDefinition,
  type InputReadRange,
  type PlayerState,
  type RecognizedCommand,
  type SessionState,
} from '@/engine'
import { createAttemptProgress, isAttemptOpen, isOutcome } from '@/engine/systems/game-modes/attempt-lifecycle'
import { getGameModeState, setGameModeState } from '@/engine/systems/game-modes/dispatch'
import { GAME_MODE_STATUS, type AttemptProgress, type GameModeDefinition, type GameModeImplementation, type GameModeProgress } from '@/engine/systems/game-modes/types'
import {
  EARLY_INPUTS,
  INPUT_EXERCISE_GAME_MODE_KIND,
  PASSING_SCORE,
  resolveInputExercise,
  type InputExerciseGameModeDefinition,
  type InputExerciseReader,
  type ResolvedInputExercise,
} from './input-exercise-goal'
import { hasTargetActivity, judgeMoves, type MoveVerdict } from './input-exercise-moves'

export const INPUT_EXERCISE_PHASE = {
  COUNTDOWN: 'countdown',
  LISTENING: 'listening',
  READING: 'reading',
  CLOSING: 'closing',
  FEEDBACK: 'feedback',
  COMPLETE: 'complete',
} as const

export const ATTEMPT_END_REASON = {
  SUCCESS: 'success',
  WRONG_MOVE: 'wrong-move',
  INPUT_NOT_COMPLETED: 'input-not-completed',
  SCORE_TOO_LOW: 'score-too-low',
  EARLY_INPUT: 'early-input',
  INCOMPLETE: 'timeout-incomplete',
  NO_INPUT: 'timeout-no-input',
} as const

type AttemptEndReason = typeof ATTEMPT_END_REASON[keyof typeof ATTEMPT_END_REASON]

export type AttemptReport = { completed: boolean; score?: number }

type InputExerciseAnalyzer<TPlayer extends PlayerState<unknown>, TReport extends AttemptReport> = {
  inspect: (target: CommandDefinition, reader: InputReaderDefinition, player: TPlayer, range: InputReadRange) => {
    hasEarlyInputs: () => boolean
    assess: () => TReport
  }
  addLaterPresses: (report: TReport, player: TPlayer, laterRange: Required<InputReadRange>) => TReport
}

export type InputExerciseResult<TReport extends AttemptReport = AttemptReport> = {
  tick: number
  success: boolean
  reason: AttemptEndReason
  command?: RecognizedCommand
  frames: number
  report?: TReport
  usedInputId?: string
}

type InputExerciseState<TReport extends AttemptReport = AttemptReport> = {
  phase: typeof INPUT_EXERCISE_PHASE[keyof typeof INPUT_EXERCISE_PHASE]
  timeoutFrames: number
  readingStartedAtTick?: number
  // Each correct move restarts the timeout.
  lastCorrectTick?: number
  lastInputTick?: number
  heldBefore: readonly string[]
  moves: RecognizedCommand[]
  report?: TReport
  // Provisional until the replacement window closes.
  verdict?: MoveVerdict & { report?: TReport; usedInputId?: string; usedExcludedInput?: boolean }
  ending?: { tick: number; reason: AttemptEndReason }
  results: InputExerciseResult<TReport>[]
}

type InputExerciseOptions<TPlayer extends PlayerState<unknown>, TReport extends AttemptReport> = {
  reader: InputExerciseReader
  analyzer?: InputExerciseAnalyzer<TPlayer, TReport>
}

export type InputExerciseGameMode<TPlayer extends PlayerState<unknown>, TReport extends AttemptReport> = {
  implementation: GameModeImplementation<InputExerciseGameModeDefinition, TPlayer>
  getState: (progress: GameModeProgress) => InputExerciseState<TReport> | undefined
  closeAttempt: (state: SessionState<TPlayer>, inputReader: InputReaderDefinition) => boolean
}

const MESSAGES: Readonly<Record<AttemptEndReason, (goalId: string, command: RecognizedCommand | undefined) => string>> = {
  [ATTEMPT_END_REASON.SUCCESS]: (goalId) => `${goalId} came out.`,
  [ATTEMPT_END_REASON.WRONG_MOVE]: (goalId, command) => `${command?.commandId ?? 'Another move'} came out instead of ${goalId}.`,
  [ATTEMPT_END_REASON.INPUT_NOT_COMPLETED]: (goalId) => `${goalId} came out, but not with the required input.`,
  [ATTEMPT_END_REASON.SCORE_TOO_LOW]: (goalId) => `${goalId} came out, but below the minimum score.`,
  [ATTEMPT_END_REASON.EARLY_INPUT]: () => 'Too early.',
  [ATTEMPT_END_REASON.INCOMPLETE]: (goalId) => `${goalId} was not finished in time.`,
  [ATTEMPT_END_REASON.NO_INPUT]: () => 'No input.',
}

const PREVIOUS_SAMPLE_INDEX = -2
const TIMEOUT_REASONS: ReadonlySet<string> = new Set([ATTEMPT_END_REASON.INCOMPLETE, ATTEMPT_END_REASON.NO_INPUT])

function requirePlayer<TPlayer extends PlayerState<unknown>>(players: readonly TPlayer[], playerId: string | undefined): TPlayer {
  const player = playerId === undefined ? players[0] : players.find(({ id }) => id === playerId)
  if (!player) throw new Error(playerId === undefined ? 'An input exercise needs a player.' : `Unknown input exercise player “${playerId}”.`)
  return player
}

function assertGoalSupported<TPlayer extends PlayerState<unknown>, TReport extends AttemptReport>(
  { id, goal }: InputExerciseGameModeDefinition,
  analyzer: InputExerciseAnalyzer<TPlayer, TReport> | undefined,
) {
  if (goal.earlyInputs !== undefined && !Object.values(EARLY_INPUTS).includes(goal.earlyInputs)) {
    throw new Error(`Input exercise “${id}” has an unknown early-input rule “${String(goal.earlyInputs)}”.`)
  }
  const { minScore = PASSING_SCORE.DEFAULT } = goal
  if (!isIntegerAtLeast(minScore, PASSING_SCORE.MIN) || minScore > PASSING_SCORE.MAX) {
    throw new Error(`Input exercise “${id}” needs a minimum score from ${PASSING_SCORE.MIN} to ${PASSING_SCORE.MAX}.`)
  }
  const needsAnalyzer = goal.input !== undefined || minScore > PASSING_SCORE.MIN || goal.earlyInputs === EARLY_INPUTS.FAIL || (goal.excludedInputs ?? []).length > 0
  if (!analyzer && needsAnalyzer) throw new Error(`Input exercise “${id}” needs an input analyzer for its goal.`)
}

function getScoreReason({ minScore = PASSING_SCORE.DEFAULT }: InputExerciseGameModeDefinition['goal'], report: AttemptReport | undefined): AttemptEndReason {
  return (report?.score ?? PASSING_SCORE.MIN) >= minScore ? ATTEMPT_END_REASON.SUCCESS : ATTEMPT_END_REASON.SCORE_TOO_LOW
}

function getSuccessReason(
  goal: InputExerciseGameModeDefinition['goal'],
  { report, usedExcludedInput }: { report?: AttemptReport; usedExcludedInput?: boolean },
): AttemptEndReason {
  if (usedExcludedInput || (goal.input && report?.completed !== true)) return ATTEMPT_END_REASON.INPUT_NOT_COMPLETED
  return getScoreReason(goal, report)
}

function hasNewInput({ lastInput: { direction, pressed }, inputHistory }: PlayerState<unknown>): boolean {
  if (pressed.length > 0) return true
  const previous = inputHistory.at(PREVIOUS_SAMPLE_INDEX)?.direction ?? NEUTRAL_INPUT.direction
  return !isNeutralDirection(direction) && !sameDirection(direction, previous)
}

function isInputExerciseDefinition(definition: GameModeDefinition): definition is InputExerciseGameModeDefinition {
  return definition.kind === INPUT_EXERCISE_GAME_MODE_KIND && isRecord(definition.goal)
}

function getEndTick(
  verdict: Pick<MoveVerdict, 'success' | 'command'> | undefined,
  ending: { tick: number },
  cancelFrames: number,
): number {
  const waitsForCancel = verdict?.success === false && cancelFrames > 0
  return waitsForCancel ? ending.tick : verdict?.command.tick ?? ending.tick
}

function isInputClosed(
  { verdict, ending, lastInputTick = 0 }: Pick<InputExerciseState, 'verdict' | 'ending' | 'lastInputTick'>,
  { lastInput }: PlayerState<unknown>,
  tick: number,
  { closingFrames: { quiet, max }, expectedStages }: ResolvedInputExercise,
): boolean {
  if (!ending || TIMEOUT_REASONS.has(ending.reason)) return true
  const endTick = verdict?.command.tick ?? ending.tick
  if (tick >= endTick + max) return true
  // Hold duration affects the miss score.
  const isHolding = verdict?.success !== true && expectedStages.some(({ heldButtons }) => heldButtons.some((button) => lastInput.held.includes(button)))
  return !isHolding && tick >= Math.max(endTick, lastInputTick) + quiet
}

function getNewMoves(events: readonly EngineEvent[], playerId: string): RecognizedCommand[] {
  return events.flatMap((event) => event.type === ENGINE_EVENT_TYPE.COMMAND && event.playerId === playerId ? [event.command] : [])
}

function countReadingFrames(startTick: number | undefined, tick: number): number {
  return startTick === undefined ? 0 : tick - startTick + 1
}

export function createInputExerciseGameMode<TPlayer extends PlayerState<unknown> = PlayerState, TReport extends AttemptReport = AttemptReport>(
  { reader, analyzer }: InputExerciseOptions<TPlayer, TReport>,
): InputExerciseGameMode<TPlayer, TReport> {
  type State = InputExerciseState<TReport>

  const stateKey = defineSystemStateKey(
    INPUT_EXERCISE_GAME_MODE_KIND,
    'implementations/game-modes/input-exercise',
    (value): value is State => isRecord(value) && 'phase' in value && 'results' in value,
  )
  const configured = new WeakMap<InputReaderDefinition, ResolvedInputExercise>()

  const resolve = (gameMode: InputExerciseGameModeDefinition, inputReader: InputReaderDefinition) => (
    configured.get(inputReader) ?? resolveInputExercise(gameMode, inputReader, reader)
  )

  const getState = (progress: GameModeProgress) => getSystemState(progress.systems, stateKey)

  const withState = <TProgress extends AttemptProgress>(progress: TProgress, state: State): TProgress => {
    const next = { ...progress }
    setSystemState(next, stateKey, state)
    return next
  }

  const readTick = (
    previous: State,
    player: TPlayer,
    events: readonly EngineEvent[],
    { tick, minSampleTick }: InputReadRange,
    goal: InputExerciseGameModeDefinition['goal'],
    exercise: ResolvedInputExercise,
    assess: () => TReport | undefined,
    findCompleted: (inputs: readonly CommandDefinition[] | undefined) => CommandDefinition | undefined,
  ): State => {
    const openedAtTick = minSampleTick ?? tick
    const isFirstTick = tick === openedAtTick
    const wasHeldBefore = (button: string) => (player.buttonHoldStartTicks[button] ?? tick) < openedAtTick
    const heldBefore = isFirstTick ? player.lastInput.held.filter((button) => wasHeldBefore(button)) : previous.heldBefore
    const isActive = hasTargetActivity(player.lastInput, exercise, heldBefore, isFirstTick)
    const readingStartedAtTick = previous.readingStartedAtTick ?? (isActive ? tick : undefined)
    const moves = [...previous.moves, ...getNewMoves(events, player.id)]
    const { verdict: judged, lastCorrectTick } = judgeMoves(moves, exercise)
    const report = readingStartedAtTick === undefined ? undefined : assess()
    const wrongButton = judged?.success && exercise.requiredButtons.length > 0
      ? judged.command.matched.flatMap((entry) => getButtonInput(entry)?.button ?? []).find((button) => !exercise.requiredButtons.includes(button))
      : undefined
    const getUsedInputId = () => {
      if (!judged?.success || !report) return undefined
      return findCompleted(report.completed ? goal.excludedInputs : goal.otherInputs)?.id
    }
    const followsCancel = judged?.success === false && exercise.cancelFrames > 0
    const createVerdict = (move: MoveVerdict): State['verdict'] => {
      const usedInputId = wrongButton ?? getUsedInputId()
      return { ...move, report, usedInputId, usedExcludedInput: usedInputId !== undefined }
    }
    const verdict = !followsCancel && judged && previous.verdict && isSameCommand(judged.command, previous.verdict.command)
      ? previous.verdict
      : judged && createVerdict(judged)
    return {
      phase: readingStartedAtTick === undefined ? INPUT_EXERCISE_PHASE.LISTENING : INPUT_EXERCISE_PHASE.READING,
      timeoutFrames: exercise.timeoutFrames,
      readingStartedAtTick,
      lastCorrectTick,
      heldBefore: heldBefore.filter((button) => player.lastInput.held.includes(button)),
      moves,
      report,
      verdict,
      results: previous.results,
    }
  }

  const findEndReason = (
    { verdict, readingStartedAtTick, lastCorrectTick }: State,
    goal: InputExerciseGameModeDefinition['goal'],
    { tick, minSampleTick }: InputReadRange,
    exercise: ResolvedInputExercise,
    hasEarlyInputs: () => boolean,
  ): AttemptEndReason | undefined => {
    const canBeEarly = verdict === undefined || (!verdict.success && verdict.command.tick === tick)
    if (goal.earlyInputs === EARLY_INPUTS.FAIL && canBeEarly && hasEarlyInputs()) return ATTEMPT_END_REASON.EARLY_INPUT
    if (verdict) {
      const waitFrames = verdict.success ? exercise.replacementFrames : exercise.failureReplacementFrames
      if (tick < verdict.command.tick + waitFrames) return undefined
      return verdict.success ? getSuccessReason(goal, verdict) : ATTEMPT_END_REASON.WRONG_MOVE
    }
    const waitedFrames = lastCorrectTick === undefined ? countReadingFrames(minSampleTick, tick) : tick - lastCorrectTick
    if (waitedFrames < exercise.timeoutFrames) return undefined
    return readingStartedAtTick === undefined ? ATTEMPT_END_REASON.NO_INPUT : ATTEMPT_END_REASON.INCOMPLETE
  }

  const finalizeAttempt = (
    progress: GameModeProgress,
    current: State & { ending: NonNullable<State['ending']> },
    player: TPlayer,
    tick: number,
    gameMode: InputExerciseGameModeDefinition,
    exercise: ResolvedInputExercise,
    events?: EngineEvent[],
  ): GameModeProgress => {
    const { ending } = current
    const command = current.verdict?.command
    const endTick = getEndTick(current.verdict, ending, exercise.cancelFrames)
    const { report: endReport } = current.verdict ?? current
    const isGraded = ending.reason === ATTEMPT_END_REASON.SUCCESS || ending.reason === ATTEMPT_END_REASON.SCORE_TOO_LOW
    const report = isGraded && endReport && analyzer ? analyzer.addLaterPresses(endReport, player, { tick, minSampleTick: endTick + 1 }) : endReport
    const reason = isGraded ? getScoreReason(gameMode.goal, report) : ending.reason
    const success = reason === ATTEMPT_END_REASON.SUCCESS
    const result: InputExerciseResult<TReport> = {
      tick: endTick,
      success,
      reason,
      command,
      frames: countReadingFrames(current.readingStartedAtTick, endTick),
      report,
      usedInputId: current.verdict?.usedInputId,
    }
    const attempts = progress.attempts + 1
    const finished = attempts >= exercise.reps
    events?.push({ type: ENGINE_EVENT_TYPE.ATTEMPT_ENDED, tick, playerId: player.id, success, reason })
    return withState({
      ...progress,
      attempts,
      successes: progress.successes + (success ? 1 : 0),
      streak: success ? progress.streak + 1 : 0,
      status: success ? GAME_MODE_STATUS.SUCCESS : GAME_MODE_STATUS.FAILURE,
      message: MESSAGES[reason](exercise.goalCommandId, command),
      outcomeAtTick: ending.tick,
      finished,
    }, {
      ...current,
      phase: finished ? INPUT_EXERCISE_PHASE.COMPLETE : INPUT_EXERCISE_PHASE.FEEDBACK,
      report,
      results: [...current.results, result],
    })
  }

  const closeAttempt = (sessionState: SessionState<TPlayer>, inputReader: InputReaderDefinition): boolean => {
    const gameModeState = getGameModeState(sessionState)
    if (!gameModeState || !isInputExerciseDefinition(gameModeState.definition)) return false
    const current = getState(gameModeState.progress)
    if (!current || current.phase !== INPUT_EXERCISE_PHASE.CLOSING || !current.ending || isOutcome(gameModeState.progress)) return false
    const gameMode = gameModeState.definition
    const exercise = resolve(gameMode, inputReader)
    const player = requirePlayer(sessionState.players, gameMode.playerId)
    setGameModeState(sessionState, gameMode, finalizeAttempt(gameModeState.progress, { ...current, ending: current.ending }, player, sessionState.tick, gameMode, exercise))
    return true
  }

  const implementation: InputExerciseGameMode<TPlayer, TReport>['implementation'] = {
    configureInput(inputReader, gameMode) {
      const exercise = resolveInputExercise(gameMode, inputReader, reader)
      configured.set(exercise.inputReader, exercise)
      return {
        inputReader: exercise.inputReader,
        historyFrames: exercise.expectedStages.length * exercise.timeoutFrames + exercise.failureReplacementFrames + exercise.closingFrames.max + 1,
      }
    },

    setup({ gameMode, players, startTick, inputReader, previous }) {
      assertGoalSupported(gameMode, analyzer)
      requirePlayer(players, gameMode.playerId)
      const exercise = resolve(gameMode, inputReader)
      const { goalCommandId, timeoutFrames, countdownFrames } = exercise
      return withState(createAttemptProgress(`Enter ${goalCommandId}.`, startTick + countdownFrames), {
        phase: countdownFrames === 0 ? INPUT_EXERCISE_PHASE.LISTENING : INPUT_EXERCISE_PHASE.COUNTDOWN,
        timeoutFrames,
        heldBefore: [],
        moves: [],
        results: (previous && getState(previous))?.results ?? [],
      })
    },

    evaluate({ tick, players }, progress, events, gameMode, { inputReader }) {
      const previous = getState(progress)
      if (!previous || isOutcome(progress) || !isAttemptOpen(progress, tick)) return progress
      const exercise = resolve(gameMode, inputReader)
      const player = requirePlayer(players, gameMode.playerId)
      const range: InputReadRange = { tick, minSampleTick: progress.attemptStartedAtTick }
      const lastInputTick = hasNewInput(player) ? tick : previous.lastInputTick
      const inspection = analyzer?.inspect(exercise.target, exercise.inputReader, player, range)
      const assess = () => inspection?.assess()
      const findCompleted = (inputs: readonly CommandDefinition[] | undefined) => inputs?.find((input) => (
        analyzer?.inspect(input, exercise.inputReader, player, range).assess().completed
      ))
      const read = previous.ending ? previous : readTick(previous, player, events, range, gameMode.goal, exercise, assess, findCompleted)
      const endReason = previous.ending ? undefined : findEndReason(read, gameMode.goal, range, exercise, () => inspection?.hasEarlyInputs() === true)
      const ending = endReason ? { tick, reason: endReason } : previous.ending
      const current: State = { ...read, lastInputTick, ending }
      if (!ending) {
        const status = current.phase === INPUT_EXERCISE_PHASE.READING ? GAME_MODE_STATUS.ACTIVE : GAME_MODE_STATUS.READY
        return withState({ ...progress, status }, current)
      }
      if (!isInputClosed(current, player, tick, exercise)) {
        return withState({ ...progress, status: GAME_MODE_STATUS.ACTIVE }, { ...current, phase: INPUT_EXERCISE_PHASE.CLOSING })
      }
      return finalizeAttempt(progress, { ...current, ending }, player, tick, gameMode, exercise, events)
    },
  }

  return { implementation, getState, closeAttempt }
}
