import {
  BUTTON_EDGE,
  isIntegerAtLeast,
  MATCHED_INPUT_KIND,
  type CommandDefinition,
  type CommandDescription,
  type InputReaderDefinition,
  type InputReaderMetadata,
  type StageRange,
} from '@/engine'
import type { GameModeDefinition } from '@/engine/systems/game-modes/types'

export const INPUT_EXERCISE_GAME_MODE_KIND = 'input-exercise'

export const EARLY_INPUTS = {
  ALLOW: 'allow',
  FAIL: 'fail',
} as const

export type InputExerciseGoal = {
  move: CommandDefinition
  stages?: StageRange
  input?: CommandDefinition
  otherInputs?: readonly CommandDefinition[]
  // These forms override a match on `input`.
  excludedInputs?: readonly CommandDefinition[]
  requiredButtons?: readonly string[]
  minScore?: number
  earlyInputs?: typeof EARLY_INPUTS[keyof typeof EARLY_INPUTS]
}

export type InputExerciseGameModeDefinition = GameModeDefinition & {
  kind: typeof INPUT_EXERCISE_GAME_MODE_KIND
  goal: InputExerciseGoal
  playerId?: string
  reps?: number
  countdownFrames?: number
  timeoutFrames?: number
  closingFrames?: ClosingFrames
}

type ClosingFrames = { quiet: number; max: number }

export type InputExerciseReader = Required<Pick<
  InputReaderMetadata,
  'describeCommand' | 'getCancelFrames' | 'getIdealFrames' | 'getReplacementFrames' | 'hasSameInput' | 'selectStagePress' | 'selectStages'
>>

// A button stage includes its preceding direction-only stages.
export type ExpectedStage = {
  // The last stage and plain releases need no intermediate move.
  commandIds: readonly string[]
  heldButtons: readonly string[]
  passingIds: readonly string[]
}

export type ResolvedInputExercise = {
  inputReader: InputReaderDefinition
  target: CommandDefinition
  goalCommandId: string
  expectedStages: readonly ExpectedStage[]
  trackingMoveIds: readonly string[]
  targetButtons: readonly string[]
  // Releases count for buttons pressed before the attempt.
  releasedButtons: readonly string[]
  reps: number
  countdownFrames: number
  timeoutFrames: number
  replacementFrames: number
  // Allows the goal to cancel an already recognized move.
  failureReplacementFrames: number
  cancelFrames: number
  closingFrames: ClosingFrames
  requiredButtons: readonly string[]
}

export class InputExerciseTimeoutError extends Error {
  constructor(id: string, timeoutFrames: number, readonly requiredFrames: number) {
    super(`Input exercise “${id}” allows ${timeoutFrames} frames, but its input needs at least ${requiredFrames}.`)
  }
}

export const MIN_REPS = 1
export const DEFAULT_REPS = 10
export const PASSING_SCORE = { MIN: 0, MAX: 100, DEFAULT: 0 } as const
export const DEFAULT_COUNTDOWN_FRAMES = 60
export const DEFAULT_TIMEOUT_FRAMES = 300
const MIN_CLOSING_FRAMES = 0
const TRACKING_PRIORITY = { HOLD: -1, PRESS: 0, RELEASE: 1 } as const
const BUTTON_GROUP_SEPARATOR = '+'

function readCount(value: number | undefined, fallback: number, name: string, minimum = fallback): number {
  const count = value ?? fallback
  if (!isIntegerAtLeast(count, minimum)) throw new Error(`Input exercise “${name}” must be an integer of at least ${minimum}.`)
  return count
}

function describeStages(command: CommandDefinition, reader: InputExerciseReader): CommandDescription['stages'] {
  const description = reader.describeCommand(command)
  if (!description) throw new Error(`The input reader cannot read command “${command.id}”.`)
  return description.stages
}

type StageDescription = CommandDescription['stages'][number]

function hasOnlyTrigger({ buttons = [] }: StageDescription, trigger: string): boolean {
  return buttons.length > 0 && buttons.every((event) => event.trigger === trigger)
}

function isHold({ buttons = [] }: StageDescription): boolean {
  return buttons.some(({ trigger }) => trigger === MATCHED_INPUT_KIND.HOLD)
}

function getTrackingOrder(stage: StageDescription): number {
  if (stage.buttons?.some(({ trigger }) => trigger === BUTTON_EDGE.RELEASE)) return TRACKING_PRIORITY.RELEASE
  return isHold(stage) ? TRACKING_PRIORITY.HOLD : TRACKING_PRIORITY.PRESS
}

function isPlainRelease(stage: StageDescription): boolean {
  return stage.directions === undefined && hasOnlyTrigger(stage, BUTTON_EDGE.RELEASE)
}

function getPressedInput({ directions, buttons = [] }: StageDescription): string {
  const presses = buttons.filter(({ trigger }) => trigger !== BUTTON_EDGE.RELEASE)
  const buttonSets = presses.reduce<string[][]>((sets, { groups }) => sets.flatMap((set) => groups.map((group) => [...set, ...group])), [[]])
  return JSON.stringify([directions, buttonSets.map((set) => set.sort().join(BUTTON_GROUP_SEPARATOR)).sort()])
}

function countsAsPress(stage: StageDescription, press: StageDescription): boolean {
  return hasOnlyTrigger(press, BUTTON_EDGE.PRESS) && getPressedInput(stage) === getPressedInput(press)
}

function getDirectionSteps({ directions }: StageDescription): string[] {
  if (!directions) return []
  return directions.steps?.map((step) => JSON.stringify(step)) ?? [JSON.stringify(directions)]
}

function findMotions(commands: readonly CommandDefinition[], reader: InputExerciseReader): { id: string; steps: string[] }[] {
  return commands.flatMap((command) => {
    const stages = reader.describeCommand(command)?.stages ?? []
    return stages.some(({ buttons }) => buttons) ? [] : [{ id: command.id, steps: stages.flatMap((stage) => getDirectionSteps(stage)) }]
  }).filter(({ steps }) => steps.length > 0)
}

function includesSteps(steps: readonly string[], part: readonly string[]): boolean {
  return steps.some((_, start) => part.every((step, offset) => steps[start + offset] === step))
}

function resolveMoves(
  move: CommandDefinition,
  stages: CommandDescription['stages'],
  { commands }: InputReaderDefinition,
  reader: InputExerciseReader,
) {
  // Earlier commands win ties, so exercise moves come first.
  const moves: CommandDefinition[] = []
  const addMove = (command: CommandDefinition): string => {
    const known = [...moves, ...commands].find((candidate) => reader.hasSameInput(candidate, command)) ?? command
    if (!moves.includes(known)) moves.push(known)
    return known.id
  }
  const goalCommandId = addMove(move)
  const trackedStages = stages.slice(0, -1)
    .map((stage, index) => ({ stage, index }))
    .filter(({ stage }) => stage.buttons !== undefined && !isPlainRelease(stage))
  // Holds can count as presses. Releases give precedence to presses.
  const stageMoves = [...trackedStages]
    .sort((first, second) => getTrackingOrder(first.stage) - getTrackingOrder(second.stage))
    .map(({ stage, index }) => ({ stage, index, id: addMove(reader.selectStages(move, { from: index, to: index })) }))
  const motions = findMotions(commands, reader)
  const expectedStages: ExpectedStage[] = []
  let steps: string[] = []
  for (const [index, stage] of stages.entries()) {
    const isLast = index === stages.length - 1
    steps.push(...getDirectionSteps(stage))
    if (!stage.buttons && !isLast) continue
    const stageSteps = steps
    steps = []
    expectedStages.push({
      commandIds: isLast
        ? []
        : stageMoves.filter((other) => other.index === index || countsAsPress(other.stage, stage)).map(({ id }) => id),
      heldButtons: (stage.buttons ?? []).flatMap(({ trigger, groups }) => trigger === BUTTON_EDGE.PRESS && !isHold(stage) ? [] : groups.flat()),
      passingIds: [
        ...motions.filter((motion) => includesSteps(stageSteps, motion.steps)).map(({ id }) => id),
        // The held buttons already cover presses without directions.
        ...(stage.directions && isHold(stage) ? [addMove(reader.selectStagePress(move, index))] : []),
      ],
    })
  }
  const trackingMoveIds = moves.filter((command) => !commands.includes(command)).map(({ id }) => id)
  const moveList = [...moves, ...commands.filter((command) => !moves.includes(command))]
  const ids = moveList.map(({ id }) => id)
  const duplicate = ids.find((id, index) => ids.indexOf(id) !== index)
  if (duplicate !== undefined) throw new Error(`Input exercise move “${duplicate}” differs from the game's move with the same id.`)
  return { goalCommandId, expectedStages, trackingMoveIds, moveList }
}

export function resolveInputExercise(
  gameMode: InputExerciseGameModeDefinition,
  inputReader: InputReaderDefinition,
  reader: InputExerciseReader,
): ResolvedInputExercise {
  const { goal } = gameMode
  const move = goal.stages ? reader.selectStages(goal.move, goal.stages) : goal.move
  const target = goal.input ?? move
  const moveStages = describeStages(move, reader)
  const { goalCommandId, expectedStages, trackingMoveIds, moveList } = resolveMoves(move, moveStages, inputReader, reader)
  const targetStages = describeStages(target, reader)
  const getIntervalFrames = (command: CommandDefinition, stages: CommandDescription['stages']) => reader.getIdealFrames(
    command,
    stages.slice(0, -1).flatMap((stage, index) => stage.buttons && !isPlainRelease(stage) ? [index] : []),
  )
  const idealFrames = Math.max(getIntervalFrames(move, moveStages), getIntervalFrames(target, targetStages))
  const timeoutFrames = readCount(gameMode.timeoutFrames, DEFAULT_TIMEOUT_FRAMES, 'timeoutFrames', 1)
  if (timeoutFrames < idealFrames) throw new InputExerciseTimeoutError(gameMode.id, timeoutFrames, idealFrames)
  const stages = [...moveStages, ...targetStages]
  const buttonEvents = stages.flatMap(({ buttons = [] }) => buttons)
  const replacementFrames = reader.getReplacementFrames(inputReader)
  const cancelFrames = reader.getCancelFrames(move)
  const { quiet, max } = gameMode.closingFrames ?? {}
  const closingQuiet = readCount(quiet, MIN_CLOSING_FRAMES, 'closingFrames.quiet')
  const closingMax = readCount(max, MIN_CLOSING_FRAMES, 'closingFrames.max')
  if (closingQuiet > closingMax) throw new Error('Input exercise “closingFrames.quiet” must not exceed “closingFrames.max”.')
  return {
    inputReader: { ...inputReader, commands: moveList },
    target,
    goalCommandId,
    expectedStages,
    trackingMoveIds,
    targetButtons: buttonEvents.flatMap(({ groups }) => groups.flat()),
    releasedButtons: buttonEvents.filter(({ trigger }) => trigger === BUTTON_EDGE.RELEASE).flatMap(({ groups }) => groups.flat()),
    reps: readCount(gameMode.reps, DEFAULT_REPS, 'reps', MIN_REPS),
    countdownFrames: readCount(gameMode.countdownFrames, DEFAULT_COUNTDOWN_FRAMES, 'countdownFrames', 0),
    timeoutFrames,
    replacementFrames,
    failureReplacementFrames: Math.max(replacementFrames, cancelFrames),
    cancelFrames,
    closingFrames: { quiet: closingQuiet, max: closingMax },
    requiredButtons: goal.requiredButtons ?? [],
  }
}
