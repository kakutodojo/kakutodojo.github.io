import { isNeutralDirection, NEUTRAL_INPUT, sameButtons, sameDirection, type CommandDescription } from '@/engine'
import { createInputGame } from '@/engine/implementations/2d/input-game'
import { createSequenceInputReader, SEQUENCE_INPUT_READER_ID } from '@/engine/implementations/2d/sequence/composition'
import { INPUT_EXERCISE_PHASE, type InputExerciseResult } from '@/engine/implementations/game-modes/input-exercise'
import { DEFAULT_COUNTDOWN_FRAMES, INPUT_EXERCISE_GAME_MODE_KIND, InputExerciseTimeoutError, type InputExerciseGameModeDefinition } from '@/engine/implementations/game-modes/input-exercise-goal'
import type { SessionDefinition } from '@/engine/loading/game-definition'
import { createSession, recordSessionInputDraft, stepSessionDraft } from '@/engine/loading/session'
import type { InputQualityReport } from '@/engine/observers/input-quality'
import { GAME_MODES_SYSTEM_ID, getGameModeState } from '@/engine/systems/game-modes/dispatch'
import { DIRECTION_STEP, type DirectionStep, type SignFacing } from '@/engine/implementations/2d/directions'
import { getDirectionStep } from '@/engine/implementations/2d/sequence/samples'
import { clipRuns, type InputRuns } from '@/features/controller/input-recorder'
import type { LiveSession } from '@/features/controller/use-input-session'
import { DEFAULT_FRAMES_PER_SECOND } from '@/features/training/constants'
import type { PracticeGame, InputScheme } from '@/features/training/types'
import { createChosenInputs, selectButtons } from '@/lib/chosen-inputs'
import { moveInputToCommand, type MoveInputCommandOptions } from '@/lib/move-input-to-command'
import { TranslatedError } from '@/lib/translated-error'
import { getReadableMotions, getReadableMoves } from './character-moves'
import { DRILL_SIDES, getShortestTimeoutSeconds, type DrillOptions, type DrillSide } from './drill-options'
import { getChosenButtons, getChosenInputs, getExerciseInput, isExerciseAvailable, type TrainerExercise } from './exercises'
import { scoreAttempt, type ScoreTarget } from './attempt-score'
import { createRawInputLog, getRecordingTicks, PRESS_RECORDING_LIMIT_FRAMES, type RecordedAttempt } from './raw-inputs'
import { getAttemptTiming, type AttemptTiming } from './input-timing'

const PLAYER_ID = 'p1'
export const FIRST_ATTEMPT_NUMBER = 1
const CLOSING_FRAMES = { quiet: 15, max: PRESS_RECORDING_LIMIT_FRAMES }
const VALIDATION_SEED = 1
const LARGEST_COUNTDOWN_SHARE = 0.5
const PENDING_CANCEL_TIMEOUTS = 1

export type InputBeforeGo = {
  directions: readonly DirectionStep[]
  directionsAfterGo: readonly DirectionStep[]
  buttons: readonly string[]
  heldUntilTick?: number
}
export type DrillResult = InputExerciseResult<InputQualityReport> & { beforeGo?: InputBeforeGo }
export type DrillAttempt = RecordedAttempt & {
  result: DrillResult
  // Misses score below zero. No input scores zero.
  score: number
  runs: InputRuns
  timing: AttemptTiming
  ignoredTicks: readonly number[]
  heldBeforeGo: readonly string[]
}

export type DrillSnapshot = {
  side: DrillSide
  phase: typeof INPUT_EXERCISE_PHASE[keyof typeof INPUT_EXERCISE_PHASE]
  timeLeft?: { frames: number; remainingFrames: number }
  successes: number
  streak: number
  report?: InputQualityReport
  endedAttempt?: DrillAttempt
  attempts: readonly DrillAttempt[]
  attemptRuns: InputRuns
  attemptNumber?: number
}

export function isReadingPhase(phase: DrillSnapshot['phase']): boolean {
  return phase === INPUT_EXERCISE_PHASE.LISTENING || phase === INPUT_EXERCISE_PHASE.READING
}

export type Drill = {
  goal: CommandDescription
  moves: ReadonlyMap<string, CommandDescription>
  cancelledMoveName?: string
  chosenInputs: readonly string[]
  chosenButtons: readonly string[]
  buttons: readonly string[]
  buttonWindowFrames: number
  createSession: (run?: DrillRun) => LiveSession<DrillSnapshot>
}

type DrillRun = { side?: DrillSide; seed?: number }

type DrillSessionOptions = Omit<DrillOptions, 'views'>
type DrillSessionDefinition = Omit<SessionDefinition<SignFacing>, 'players'> & { goal: CommandDescription; scoreTarget: ScoreTarget }

export type DrillGame = Pick<PracticeGame, 'inputReader' | 'inputMotions' | 'inputMoves' | 'graders'>

type DrillDefinition = {
  exercise: TrainerExercise
  scheme: Pick<InputScheme, 'actions' | 'buttonAliases' | 'buttonPriority'>
  game: DrillGame
  options: DrillSessionOptions
}

const reader = createSequenceInputReader()
const inputGame = createInputGame({ reader })

function hasInput({ direction, held }: InputRuns[number]): boolean {
  return held.length > 0 || !isNeutralDirection(direction)
}

function getEnteredDirections(runs: InputRuns, facing: SignFacing): DirectionStep[] {
  return runs
    .map(({ direction }) => getDirectionStep(direction, facing))
    .filter((step, index, steps) => step !== DIRECTION_STEP.NEUTRAL && step !== steps[index - 1])
}

function getInputBeforeGo(runs: InputRuns, runsAfterGo: InputRuns, attemptStartTick: number, facing: SignFacing): InputBeforeGo | undefined {
  const last = runs.at(-1)
  if (!runs.some((run) => hasInput(run))) return undefined
  return {
    directions: getEnteredDirections(runs, facing),
    directionsAfterGo: getEnteredDirections(runsAfterGo, facing),
    buttons: [...new Set(runs.flatMap(({ held }) => held))],
    heldUntilTick: last && hasInput(last) ? attemptStartTick : undefined,
  }
}

// Input delay leaves unread frames after “Go!”.
function addUnreadFrames(runs: InputRuns, goTick: number, frames: number): InputRuns {
  if (frames <= 0) return runs
  const [first, ...others] = runs
  return first && !hasInput(first)
    ? [{ ...first, startTick: goTick, frames: first.frames + frames }, ...others]
    : [{ direction: NEUTRAL_INPUT.direction, held: NEUTRAL_INPUT.held, startTick: goTick, frames }, ...runs]
}

function mergeEqualRuns(runs: InputRuns): InputRuns {
  const merged: InputRuns = []
  for (const run of runs) {
    const previous = merged.at(-1)
    if (previous && sameDirection(previous.direction, run.direction) && sameButtons(previous.held, run.held)) {
      merged[merged.length - 1] = { ...previous, frames: previous.frames + run.frames }
    } else merged.push(run)
  }
  return merged
}

export function getLastTick(runs: InputRuns): number {
  const last = runs.at(-1)
  return last ? last.startTick + last.frames - 1 : 0
}

// Buttons can outlast the direction.
function isStillHeld({ direction, held }: InputRuns[number], last: InputRuns[number]): boolean {
  return last.held.length > 0 ? last.held.some((button) => held.includes(button)) : sameDirection(direction, last.direction)
}

type OpenInputs = { runs: InputRuns; endTick: number; limitTick: number; nextStartTick?: number }

function getHeldIntoNextAttempt(last: InputRuns[number], readRuns: InputRuns, { endTick, limitTick, nextStartTick = Infinity }: OpenInputs): InputRuns {
  const laterRuns = clipRuns(readRuns, endTick + 1, limitTick)
  const endIndex = laterRuns.findIndex((run) => !isStillHeld(run, last))
  return clipRuns(endIndex < 0 ? laterRuns : laterRuns.slice(0, endIndex), nextStartTick, limitTick)
    .map((run) => ({ ...run, held: run.held.filter((button) => last.held.includes(button)) }))
}

function addLaterInputs(open: OpenInputs, readRuns: InputRuns): InputRuns {
  const { runs, endTick, limitTick, nextStartTick = Infinity } = open
  const last = runs.at(-1)
  if (!last) return runs
  const laterRuns = clipRuns(readRuns, endTick + 1, Math.min(limitTick, nextStartTick - 1))
  const allRuns = mergeEqualRuns([...runs, ...laterRuns, ...getHeldIntoNextAttempt(last, readRuns, open)])
  const lastInput = allRuns.filter((run) => hasInput(run))
  return clipRuns(allRuns, 0, Math.max(endTick, getLastTick(lastInput)))
}

function isSameSnapshot(first: DrillSnapshot, second: DrillSnapshot): boolean {
  return (Object.keys(second) as (keyof DrillSnapshot)[]).every((key) => first[key] === second[key])
}

function toFrames(seconds: number): number {
  return Math.round(seconds * DEFAULT_FRAMES_PER_SECOND)
}

function getCountdownFrames({ pauseSeconds }: DrillSessionOptions): number {
  return Math.min(DEFAULT_COUNTDOWN_FRAMES, Math.floor(toFrames(pauseSeconds.min) * LARGEST_COUNTDOWN_SHARE))
}

function createSessionSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0]!
}

type Choice = ReturnType<typeof getChosenInputs>
type GoalChoices = { inputs: Choice; buttons: Choice }

const NO_CHOICE: Choice = { chosen: [], others: [] }
const NO_CHOICES: GoalChoices = { inputs: NO_CHOICE, buttons: NO_CHOICE }

function createGoal(exercise: TrainerExercise, { buttonAliases }: Pick<InputScheme, 'buttonAliases'>, { motions, graders, priority }: Pick<MoveInputCommandOptions, 'motions' | 'graders' | 'priority'> = {}, { inputs, buttons }: GoalChoices = NO_CHOICES) {
  const { input, stages, conditions = {}, stageGaps, holdDurations, chargeDurations, regions, rotation, alternatives, cancelledMove, choices, length, motion } = exercise
  const moveOptions = { stageGaps, holdDurations, chargeDurations, regions, rotation, alternatives, cancelledMove, buttonAliases }
  const gameOptions = { ...moveOptions, motions, graders, grading: { choices, length, motion }, priority }
  const move = moveInputToCommand(input, gameOptions)
  const selectDrilled = (command: typeof move) => stages ? reader.metadata.selectStages(command, stages) : command
  const hasChosenInputs = inputs.chosen.length > 0
  const hasChosenButtons = buttons.chosen.length > 0
  const counted = hasChosenInputs ? createChosenInputs(input, inputs.chosen, gameOptions) : { command: move, shown: moveInputToCommand(input, moveOptions) }
  const selectCounted = (command: typeof move, chosenButtons: readonly string[]) => selectDrilled(selectButtons(command, chosenButtons))
  const otherMotions = hasChosenInputs ? inputs.others.map((motion) => ({ ...selectDrilled(createChosenInputs(input, [motion], gameOptions).command), id: motion })) : []
  const excludedInputs = otherMotions.filter(({ id }) => inputs.chosen.some((motion) => id.startsWith(motion)))
  const otherInputs = [
    ...otherMotions,
    ...(hasChosenButtons ? buttons.others.map((button) => ({ ...selectCounted(counted.command, [button]), id: button })) : []),
  ]
  const description = reader.metadata.describeCommand(selectCounted(counted.shown, buttons.chosen))
  if (!description) throw new Error(`The input reader cannot read “${input}”.`)
  const drilledStages = stages ? counted.command.stages.slice(stages.from, stages.to + 1) : counted.command.stages
  const cancelStage = counted.command.stages.map(({ directions, buttons: stageButtons }) => directions !== undefined && stageButtons !== undefined).lastIndexOf(true)
  const keepsCancel = !stages || (cancelStage >= stages.from && cancelStage <= stages.to)
  const scoredCommand = selectButtons({ ...counted.command, stages: drilledStages, cancelledMove: keepsCancel ? counted.command.cancelledMove : undefined }, buttons.chosen)
  return { scoredCommand, goal: { move, stages, input: hasChosenInputs || hasChosenButtons ? selectCounted(counted.command, buttons.chosen) : undefined, otherInputs, excludedInputs, requiredButtons: buttons.chosen, earlyInputs: conditions.earlyInputs }, description }
}

export function describeExercise(exercise: TrainerExercise, scheme: Pick<InputScheme, 'buttonAliases'>): CommandDescription {
  return createGoal({ ...exercise, input: getExerciseInput(exercise) }, scheme).description
}

function getChoices({ exercise, scheme, game, options }: DrillDefinition): GoalChoices {
  const inputs = getChosenInputs(exercise, getReadableMotions(exercise.moves, game, scheme), options.inputs, scheme.buttonAliases)
  if (exercise.choices && inputs.chosen.length === 0) throw new Error(`None of the choices of “${exercise.id}” can be used for “${exercise.input}”.`)
  return { inputs, buttons: getChosenButtons(exercise, scheme, options.buttons) }
}

function defineDrill(definition: DrillDefinition): DrillSessionDefinition {
  const { exercise, scheme, game, options } = definition
  const { inputReader, inputMoves = [] } = game
  const motions = getReadableMotions(exercise.moves, game, scheme)
  const { id, name, input } = exercise
  const { buttonAliases } = scheme
  const { scoredCommand, goal, description } = createGoal(exercise, scheme, { motions, graders: game.graders, priority: inputMoves.find((candidate) => candidate.input === input)?.priority }, getChoices(definition))
  const countdownFrames = getCountdownFrames(options)
  const feedbackFrames = {
    min: toFrames(options.pauseSeconds.min) - countdownFrames,
    max: toFrames(options.pauseSeconds.max) - countdownFrames,
  }
  const gameMode: InputExerciseGameModeDefinition = {
    id,
    kind: INPUT_EXERCISE_GAME_MODE_KIND,
    name,
    description: input,
    goal: { ...goal, minScore: options.minScore },
    reps: options.reps,
    countdownFrames: countdownFrames + options.inputDelayFrames,
    timeoutFrames: toFrames(options.timeoutSeconds),
    closingFrames: CLOSING_FRAMES,
  }
  return {
    goal: description,
    scoreTarget: { command: scoredCommand, buttonAliases, buttonWindowFrames: inputReader.simultaneousButtonWindow },
    engine: {
      inputReader: {
        id: exercise.id,
        kind: SEQUENCE_INPUT_READER_ID,
        config: { ...inputReader, buttonPriority: scheme.buttonPriority },
        commands: [
          ...scheme.actions.map((action) => moveInputToCommand(action)),
          ...getReadableMoves(exercise.moves, game, scheme)
            .filter((candidate) => candidate.input !== input && isExerciseAvailable(candidate, scheme))
            .map(({ input: other, priority, cancelledMove, chargeDurations }) => moveInputToCommand(other, { priority, motions, graders: game.graders, buttonAliases, cancelledMove, chargeDurations })),
        ],
      },
      inputRunHistoryLimit: getAttemptFrames(description, options),
      outcomeResetFrames: { failure: feedbackFrames, success: feedbackFrames },
      systems: { [GAME_MODES_SYSTEM_ID]: { definitions: [gameMode] } },
    },
    gameModeId: id,
    inputDelayFrames: options.inputDelayFrames,
  }
}

function addPlayer(definition: DrillSessionDefinition, side: DrillSide): SessionDefinition<SignFacing> {
  return { ...definition, players: [{ id: PLAYER_ID, facing: DRILL_SIDES[side].facing }] }
}

function getAttemptFrames({ stages }: CommandDescription, options: DrillSessionOptions): number {
  return (stages.length + PENDING_CANCEL_TIMEOUTS) * toFrames(options.timeoutSeconds) + CLOSING_FRAMES.max + getCountdownFrames(options) + options.inputDelayFrames
}

function getExerciseProgress(state: ReturnType<typeof createSession>['state']) {
  const progress = getGameModeState(state)?.progress
  const exercise = progress && inputGame.getExerciseState(progress)
  if (!exercise) throw new Error('The drill has no exercise state.')
  return { progress, exercise }
}

function startSession(definition: DrillSessionDefinition, options: DrillSessionOptions, hasCancelledMove: boolean, { side = options.side, seed = createSessionSeed() }: DrillRun): LiveSession<DrillSnapshot> {
  const countdownFrames = getCountdownFrames(options)
  const { facing } = DRILL_SIDES[side]
  const { state, runtime } = createSession(inputGame, addPlayer(definition, side), seed)
  const rawInputLog = createRawInputLog(options.inputDelayFrames)
  const openInputs = new Map<number, OpenInputs>()
  let attempts: readonly DrillAttempt[] = []
  let endedRuns: InputRuns = []
  let shown: DrillSnapshot | undefined
  let isStopped = false

  const getExercise = () => getExerciseProgress(state)
  const getRuns = () => state.players[0]?.inputRuns ?? []
  const getGoTick = ({ progress }: ReturnType<typeof getExercise>) => progress.attemptStartedAtTick - options.inputDelayFrames
  const getPhase = (current: ReturnType<typeof getExercise>): DrillSnapshot['phase'] => {
    if (isStopped) return INPUT_EXERCISE_PHASE.COMPLETE
    const { phase } = current.exercise
    return phase === INPUT_EXERCISE_PHASE.COUNTDOWN && state.tick >= getGoTick(current) ? INPUT_EXERCISE_PHASE.LISTENING : phase
  }
  const isFinished = () => getPhase(getExercise()) === INPUT_EXERCISE_PHASE.COMPLETE

  const isOpen = (current: ReturnType<typeof getExercise>) => {
    const phase = getPhase(current)
    return isReadingPhase(phase) || phase === INPUT_EXERCISE_PHASE.CLOSING
  }

  const getRunsSinceGo = (current: ReturnType<typeof getExercise>, toTick: number): InputRuns => {
    const goTick = getGoTick(current)
    const { attemptStartedAtTick } = current.progress
    const runs = clipRuns(getRuns(), attemptStartedAtTick, toTick)
    return addUnreadFrames(runs, goTick, Math.min(attemptStartedAtTick - 1, toTick) - goTick + 1)
  }

  const getAttemptRuns = (current: ReturnType<typeof getExercise>): InputRuns => {
    if (!isOpen(current)) return endedRuns
    const { verdict, ending } = current.exercise
    const isWaitingForCancel = hasCancelledMove && verdict?.success === false
    const endTick = (isWaitingForCancel ? undefined : verdict?.command.tick) ?? ending?.tick ?? state.tick
    const runs = getRunsSinceGo(current, endTick)
    return ending ? addLaterInputs({ runs, endTick, limitTick: state.tick }, getRuns()) : runs
  }

  const getTimeLeft = (current: ReturnType<typeof getExercise>): DrillSnapshot['timeLeft'] => {
    const phase = getPhase(current)
    const goTick = getGoTick(current)
    const { lastCorrectTick, timeoutFrames } = current.exercise
    if (phase === INPUT_EXERCISE_PHASE.COUNTDOWN) return { frames: countdownFrames, remainingFrames: Math.min(countdownFrames, Math.max(0, goTick - state.tick)) }
    if (!isOpen(current)) return undefined
    const startTick = lastCorrectTick === undefined ? goTick : lastCorrectTick + 1 - options.inputDelayFrames
    const remainingFrames = startTick + timeoutFrames - 1 - state.tick
    return { frames: timeoutFrames, remainingFrames: Math.min(timeoutFrames, Math.max(0, remainingFrames)) }
  }

  const applyRecordingUpdates = (updates: ReturnType<typeof rawInputLog.add>) => {
    if (updates.size === 0) return
    attempts = attempts.map((attempt, index) => {
      const recorded = updates.get(index)
      return recorded ? { ...attempt, ...recorded } : attempt
    })
  }

  const addEndedAttempt = () => {
    const current = getExercise()
    const { results } = current.exercise
    const result = results.at(-1)
    if (!result || results.length === attempts.length) return
    const { attemptStartedAtTick } = current.progress
    const oldRuns = getRuns().filter(({ startTick }) => startTick < attemptStartedAtTick)
    const countdownStart = attemptStartedAtTick - countdownFrames
    const endedAtMove = getRunsSinceGo(current, result.tick)
    const inputBeforeGo = result.success
      ? undefined
      : getInputBeforeGo(clipRuns(getRuns(), countdownStart, attemptStartedAtTick - 1), endedAtMove, attemptStartedAtTick, facing)
    const recorded = rawInputLog.openAttempt(attempts.length, getGoTick(current), result.tick)
    const timing = getAttemptTiming({ goal: definition.goal, attempt: recorded.times, holds: recorded.holds, facing, hasCancelledMove, analysis: result.report?.analysis })
    const beforeGo = oldRuns.at(-1)
    const firstRead = endedAtMove.find(({ startTick }) => startTick === attemptStartedAtTick)
    const heldBeforeGo = firstRead?.held.filter((button) => beforeGo?.held.includes(button)) ?? []
    const open = { runs: endedAtMove, endTick: result.tick, limitTick: getRecordingTicks(recorded.times).limitTick }
    const runs = addLaterInputs(open, getRuns())
    const attempt = {
      ...recorded,
      result: inputBeforeGo ? { ...result, beforeGo: inputBeforeGo } : result,
      runs,
      timing,
      ignoredTicks: heldBeforeGo.length > 0 ? [attemptStartedAtTick] : [],
      heldBeforeGo,
    }
    attempts = [...attempts, { ...attempt, score: scoreAttempt(attempt, facing, definition.scoreTarget) }]
    endedRuns = runs
    openInputs.set(attempts.length - 1, open)
  }

  const addInputsAfterMoves = () => {
    const readRuns = getRuns()
    const { attemptStartedAtTick } = getExercise().progress
    for (const [index, saved] of openInputs) {
      const nextStartTick = saved.nextStartTick ?? (attemptStartedAtTick > saved.endTick ? attemptStartedAtTick : undefined)
      const open = { ...saved, nextStartTick }
      const runs = addLaterInputs(open, readRuns)
      const isGrowing = getLastTick(runs) === state.tick
      const isClosed = state.tick >= open.limitTick || (!isGrowing && nextStartTick !== undefined && state.tick >= nextStartTick)
      const savedRuns = attempts[index]?.runs ?? []
      const hasNewRun = runs.length !== savedRuns.length || (!isGrowing && getLastTick(runs) !== getLastTick(savedRuns))
      if (index === attempts.length - 1 && (isGrowing || hasNewRun)) endedRuns = runs
      if (isClosed || hasNewRun) attempts = attempts.map((candidate, attemptIndex) => attemptIndex === index ? { ...candidate, runs } : candidate)
      if (isClosed) openInputs.delete(index)
      else openInputs.set(index, open)
    }
  }

  const isRecording = () => rawInputLog.hasOpenRecordings() || openInputs.size > 0

  return {
    step(input) {
      const wasFinished = isFinished()
      if (wasFinished && !isRecording()) return
      const inputs = { [PLAYER_ID]: input }
      if (!wasFinished) stepSessionDraft(state, runtime, inputs)
      else recordSessionInputDraft(state, runtime, inputs)
      if (!wasFinished && state.tick === getGoTick(getExercise())) rawInputLog.startAttempt()
      applyRecordingUpdates(rawInputLog.add(state.tick, input.timing))
      if (!wasFinished) addEndedAttempt()
      addInputsAfterMoves()
    },
    stop() {
      isStopped = true
      if (inputGame.closeExerciseAttempt(state, runtime.inputReader)) addEndedAttempt()
    },
    getSnapshot() {
      const current = getExercise()
      const { progress, exercise } = current
      const phase = getPhase(current)
      const isOver = phase === INPUT_EXERCISE_PHASE.FEEDBACK || phase === INPUT_EXERCISE_PHASE.COMPLETE
      const next: DrillSnapshot = {
        side,
        phase,
        timeLeft: getTimeLeft(current),
        successes: progress.successes,
        streak: progress.streak,
        report: isStopped ? undefined : exercise.report,
        endedAttempt: isOver ? attempts.at(-1) : undefined,
        attempts,
        attemptRuns: getAttemptRuns(current),
        attemptNumber: isOpen(current) ? attempts.length + FIRST_ATTEMPT_NUMBER : attempts.length || undefined,
      }
      if (!shown || !isSameSnapshot(shown, next)) shown = next
      return shown
    },
    isFinished,
    isRecording,
  }
}

function resolveCommands(session: SessionDefinition<SignFacing>) {
  try {
    return createSession(inputGame, session, VALIDATION_SEED).runtime.inputReader.commands
  } catch (error) {
    if (!(error instanceof InputExerciseTimeoutError)) throw error
    const seconds = getShortestTimeoutSeconds(error.requiredFrames)
    throw new TranslatedError((i18n) => i18n.t('inputTrainer.options.moveTimeTooShort', { seconds }))
  }
}

export function getAttemptHistory(
  { attempts, attemptRuns, attemptNumber }: Pick<DrillSnapshot, 'attempts' | 'attemptRuns' | 'attemptNumber'>,
  selectedResult: DrillResult | undefined,
): { runs: InputRuns; attemptNumber?: number } {
  const selectedIndex = attempts.findIndex(({ result }) => result === selectedResult)
  const shownNumber = selectedIndex < 0 ? attemptNumber : selectedIndex + FIRST_ATTEMPT_NUMBER
  const ended = shownNumber === undefined ? undefined : attempts[shownNumber - FIRST_ATTEMPT_NUMBER]
  return { runs: ended && shownNumber !== attemptNumber ? ended.runs : attemptRuns, attemptNumber: shownNumber }
}

export function createDrill(definition: DrillDefinition): Drill {
  const session = defineDrill(definition)
  const choices = getChoices(definition)
  const commands = resolveCommands(addPlayer(session, definition.options.side))
  return {
    goal: session.goal,
    moves: new Map(commands.flatMap((command) => {
      const description = reader.metadata.describeCommand(command)
      return description ? [[command.id, description]] : []
    })),
    cancelledMoveName: definition.exercise.cancelledMove?.name,
    chosenInputs: choices.inputs.chosen,
    chosenButtons: choices.buttons.chosen,
    buttons: definition.scheme.actions,
    buttonWindowFrames: definition.game.inputReader.simultaneousButtonWindow,
    createSession: (run = {}) => startSession(session, definition.options, definition.exercise.cancelledMove !== undefined, run),
  }
}
