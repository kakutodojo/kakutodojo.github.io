import {
  AXIS_NEUTRAL,
  NEUTRAL_INPUT,
  type Direction,
  type InputHistorySample,
  type PlayerInputFrame,
  type PlayerState,
} from './types'

export const DEFAULT_INPUT_HISTORY_LIMIT = 120
const DEFAULT_INPUT_RUN_HISTORY_LIMIT = 20

export function isNeutralDirection(direction: Direction): boolean {
  for (const axisId in direction) {
    if ((direction[axisId] ?? AXIS_NEUTRAL) !== AXIS_NEUTRAL) return false
  }
  return true
}

export function sameDirection(first: Direction, second: Direction): boolean {
  for (const axisId in first) {
    if ((first[axisId] ?? AXIS_NEUTRAL) !== (second[axisId] ?? AXIS_NEUTRAL)) return false
  }
  for (const axisId in second) {
    if (!(axisId in first) && (second[axisId] ?? AXIS_NEUTRAL) !== AXIS_NEUTRAL) return false
  }
  return true
}

export function hasInputActivity(
  sample: Pick<InputHistorySample, 'direction' | 'pressed' | 'held' | 'released'>,
  relevantHeldButtons: readonly string[] = sample.held,
): boolean {
  return !isNeutralDirection(sample.direction)
    || sample.pressed.length > 0
    || sample.released.length > 0
    || sample.held.some((button) => relevantHeldButtons.includes(button))
}

// Pre-attempt holds can still release during the attempt.
export function ignoreButtons<TSample extends Pick<InputHistorySample, 'pressed' | 'held' | 'released'>>(
  sample: TSample,
  ignored: readonly string[],
  usedReleases: readonly string[],
): TSample {
  const isKept = (button: string) => !ignored.includes(button)
  return {
    ...sample,
    pressed: sample.pressed.filter((button) => isKept(button)),
    held: sample.held.filter((button) => isKept(button)),
    released: sample.released.filter((button) => isKept(button) || usedReleases.includes(button)),
  }
}

export function sameButtons(first: readonly string[], second: readonly string[]): boolean {
  const firstButtons = new Set(first)
  const secondButtons = new Set(second)
  return firstButtons.size === secondButtons.size && [...firstButtons].every((button) => secondButtons.has(button))
}

export function cloneInput(input: PlayerInputFrame): PlayerInputFrame {
  return {
    ...input,
    direction: { ...input.direction },
    held: [...input.held],
    pressed: [...input.pressed],
    released: [...input.released],
    directionalButtons: input.directionalButtons && {
      held: [...input.directionalButtons.held],
      pressed: [...input.directionalButtons.pressed],
      released: [...input.directionalButtons.released],
    },
    directionalActions: input.directionalActions && [...input.directionalActions],
    ...(input.timing ? { timing: { ...input.timing, edges: input.timing.edges.map((edge) => ({ ...edge })), sourceHolds: input.timing.sourceHolds?.map((hold) => ({ ...hold, inputs: hold.inputs.map((bound) => ({ ...bound })) })) } } : {}),
  }
}

function updateInputRuns(
  player: Pick<PlayerState<unknown>, 'inputRuns'>,
  input: PlayerInputFrame,
  tick: number,
  inputRunHistoryLimit: number,
) {
  const last = player.inputRuns.at(-1)
  if (last && sameDirection(last.direction, input.direction) && sameButtons(last.held, input.held)) {
    last.frames += 1
    return
  }
  player.inputRuns.push({ direction: { ...input.direction }, held: [...input.held], startTick: tick, frames: 1 })
  if (player.inputRuns.length > inputRunHistoryLimit) player.inputRuns.shift()
}

function updateHoldStartTicks(
  player: Pick<PlayerState<unknown>, 'buttonHoldStartTicks' | 'axisHoldStartTicks'>,
  input: PlayerInputFrame,
  previousInput: PlayerInputFrame,
  tick: number,
) {
  const buttonIds = new Set([...previousInput.held, ...input.held])
  for (const button of buttonIds) {
    const wasHeld = previousInput.held.includes(button)
    const isHeld = input.held.includes(button)
    if (wasHeld === isHeld) continue
    if (isHeld) player.buttonHoldStartTicks[button] = tick
    else delete player.buttonHoldStartTicks[button]
  }

  const axisIds = new Set([...Object.keys(previousInput.direction), ...Object.keys(input.direction)])
  for (const axisId of axisIds) {
    const previousValue = previousInput.direction[axisId] ?? AXIS_NEUTRAL
    const nextValue = input.direction[axisId] ?? AXIS_NEUTRAL
    if (previousValue === nextValue) continue
    if (nextValue === AXIS_NEUTRAL) delete player.axisHoldStartTicks[axisId]
    else player.axisHoldStartTicks[axisId] = tick
  }
}

export function createPlayerState<TFacing>(id: string, facing: TFacing): PlayerState<TFacing> {
  return {
    id,
    facing,
    buttonHoldStartTicks: {},
    axisHoldStartTicks: {},
    lastInput: cloneInput(NEUTRAL_INPUT),
    inputHistory: [],
    inputRuns: [],
  }
}

export function updateInput<TFacing>(
  player: Pick<PlayerState<TFacing>, 'facing' | 'lastInput' | 'inputHistory' | 'inputRuns' | 'buttonHoldStartTicks' | 'axisHoldStartTicks'>,
  input: PlayerInputFrame,
  tick: number,
  inputHistoryLimit = DEFAULT_INPUT_HISTORY_LIMIT,
  inputRunHistoryLimit = DEFAULT_INPUT_RUN_HISTORY_LIMIT,
) {
  const previousInput = player.lastInput
  player.lastInput = cloneInput(input)
  const snapshot = cloneInput(input)
  updateHoldStartTicks(player, snapshot, previousInput, tick)
  player.inputHistory.push({ tick, ...snapshot, facing: player.facing })
  if (player.inputHistory.length > inputHistoryLimit) {
    player.inputHistory.splice(0, player.inputHistory.length - inputHistoryLimit)
  }
  updateInputRuns(player, snapshot, tick, inputRunHistoryLimit)
}
