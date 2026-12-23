import {
  cloneInput,
  defineSystemStateKey,
  getSystemState,
  isRecord,
  NEUTRAL_INPUT,
  setSystemState,
  type InputTiming,
  type PlayerInputFrame,
  type PlayerState,
  type RecognizedCommand,
  type SessionState,
} from '@/engine'

export type SessionInputFrame = Omit<PlayerInputFrame, 'timing'> & { timing?: Omit<InputTiming, 'sampledTick'> }

type SessionInputState = {
  delayed: Record<string, PlayerInputFrame[]>
  recognized: Record<string, RecognizedCommand[]>
}

type SystemsOwner = Pick<SessionState, 'systems'>

function isSessionInputState(value: unknown): value is SessionInputState {
  return isRecord(value) && 'delayed' in value && 'recognized' in value
}

const SESSION_INPUT_KEY = defineSystemStateKey('session-input', 'loading/session-input', isSessionInputState)

function getInputState(state: SystemsOwner): SessionInputState {
  return getSystemState(state.systems, SESSION_INPUT_KEY) ?? { delayed: {}, recognized: {} }
}

export function delayInput(
  state: Pick<SessionState, 'systems' | 'tick'>,
  playerId: string,
  { timing, ...input }: SessionInputFrame,
  delayFrames: number,
): PlayerInputFrame {
  const sampled: PlayerInputFrame = { ...input, ...(timing ? { timing: { ...timing, sampledTick: state.tick } } : {}) }
  if (delayFrames === 0) return sampled
  const inputState = getInputState(state)
  // The host can reuse the frame while it is queued.
  const queue = [...(inputState.delayed[playerId] ?? []), cloneInput(sampled)]
  const due = queue.length > delayFrames ? queue.shift() : undefined
  setSystemState(state, SESSION_INPUT_KEY, { ...inputState, delayed: { ...inputState.delayed, [playerId]: queue } })
  return due ?? NEUTRAL_INPUT
}

export function getRecognizedCommands(state: SystemsOwner, playerId: string): readonly RecognizedCommand[] {
  return getInputState(state).recognized[playerId] ?? []
}

export function keepRecognizedCommands(state: SystemsOwner, player: PlayerState<unknown>, recognized: readonly RecognizedCommand[]) {
  const inputState = getInputState(state)
  const known = getRecognizedCommands(state, player.id)
  // Only commands still in history can be replaced.
  const oldestTick = player.inputHistory[0]?.tick ?? 0
  const kept = known.filter((command) => command.tick >= oldestTick)
  if (recognized.length === 0 && kept.length === known.length) return
  setSystemState(state, SESSION_INPUT_KEY, { ...inputState, recognized: { ...inputState.recognized, [player.id]: [...kept, ...recognized] } })
}

export function forgetRecognizedCommands(state: SystemsOwner) {
  setSystemState(state, SESSION_INPUT_KEY, { ...getInputState(state), recognized: {} })
}
