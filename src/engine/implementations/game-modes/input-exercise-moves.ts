import {
  BUTTON_EDGE,
  dropReplacedCommands,
  getButtonInput,
  getPresses,
  hasInputActivity,
  ignoreButtons,
  includesPress,
  type PlayerInputFrame,
  type RecognizedCommand,
} from '@/engine'
import type { ExpectedStage, ResolvedInputExercise } from './input-exercise-goal'

export type MoveVerdict = {
  success: boolean
  command: RecognizedCommand
}

type MoveJudgement = {
  verdict?: MoveVerdict
  lastCorrectTick?: number
}

function isHeldLater({ matched }: RecognizedCommand, stages: readonly ExpectedStage[]): boolean {
  return matched.length > 0 && matched.every((entry) => {
    const button = getButtonInput(entry)?.button
    return button !== undefined && stages.some(({ heldButtons }) => heldButtons.includes(button))
  })
}

export function judgeMoves(
  recognized: readonly RecognizedCommand[],
  { goalCommandId, expectedStages, trackingMoveIds }: Pick<ResolvedInputExercise, 'goalCommandId' | 'expectedStages' | 'trackingMoveIds'>,
): MoveJudgement {
  let lastCorrectTick: number | undefined
  let stage = 0
  let used: ReturnType<typeof getPresses> = []
  let completed: typeof used = []
  for (const command of dropReplacedCommands(recognized)) {
    if (command.commandId === goalCommandId) return { verdict: { success: true, command }, lastCorrectTick }
    const presses = getPresses(command.matched)
    const isFirstPress = !presses.some(({ button }) => used.some((press) => press.button === button))
    const hasNewPress = presses.some((press) => !includesPress(used, press))
    used = [...used, ...presses]

    const next = expectedStages.findIndex(({ commandIds }, index) => index >= stage && (commandIds.length > 0 || index === expectedStages.length - 1))
    // A plain release needs a preceding press.
    if (isFirstPress && isHeldLater(command, expectedStages.slice(stage, next))) continue
    // A later hold can match a press already spent on a tap.
    const isUsedUp = presses.some((press) => includesPress(completed, press))
    if (!isUsedUp && expectedStages[next]?.commandIds.includes(command.commandId)) {
      stage = next + 1
      lastCorrectTick = command.tick
      completed = [...completed, ...presses]
      continue
    }
    const isOnTheWay = expectedStages.slice(stage, next + 1).some(({ passingIds }) => passingIds.includes(command.commandId))
      || isHeldLater(command, expectedStages.slice(next))
      || (!hasNewPress && trackingMoveIds.includes(command.commandId))
    if (!isOnTheWay) return { verdict: { success: false, command }, lastCorrectTick }
  }
  return { lastCorrectTick }
}

export function hasTargetActivity(
  input: PlayerInputFrame,
  { targetButtons, releasedButtons }: Pick<ResolvedInputExercise, 'targetButtons' | 'releasedButtons'>,
  heldBefore: readonly string[],
  isFirstTick: boolean,
): boolean {
  if (input.timing?.edges.some(({ change }) => change === BUTTON_EDGE.PRESS)) return true
  const attemptInput = ignoreButtons(input, heldBefore, releasedButtons)
  // First-tick releases come from presses before the attempt.
  return hasInputActivity(isFirstTick ? { ...attemptInput, released: [] } : attemptInput, targetButtons)
}
