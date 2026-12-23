import {
  defineRuntimeSystemKey,
  defineSystemStateKey,
  getRuntimeSystem,
  getSystemState,
  isRecord,
  setSystemState,
  type EngineEvent,
  type InputReaderDefinition,
  type PlayerInputFrame,
  type PlayerState,
  type SessionState,
} from '@/engine'
import type { GameModeDefinition, GameModeImplementation, GameModeInput, GameModeProgress, GameModeSetupContext } from './types'

export const GAME_MODES_SYSTEM_ID = 'game-modes'
const GAME_MODES_OWNER = `systems/${GAME_MODES_SYSTEM_ID}`

type GameModeState = {
  definition: GameModeDefinition
  progress: GameModeProgress
}

type GameModeRuntime = { systems: Record<string, unknown> }

function isGameModeState(value: unknown): value is GameModeState {
  return isRecord(value) && 'definition' in value && 'progress' in value
}

function isGameModeMap(value: unknown): value is ReadonlyMap<string, GameModeImplementation> {
  return value instanceof Map
}

const GAME_MODE_STATE_KEY = defineSystemStateKey(GAME_MODES_SYSTEM_ID, GAME_MODES_OWNER, isGameModeState)
const GAME_MODE_RUNTIME_KEY = defineRuntimeSystemKey(GAME_MODES_SYSTEM_ID, GAME_MODES_OWNER, isGameModeMap)

export function getGameModeState(state: Pick<SessionState, 'systems'>): GameModeState | undefined {
  return getSystemState(state.systems, GAME_MODE_STATE_KEY)
}

export function setGameModeState(state: Pick<SessionState, 'systems'>, definition: GameModeDefinition, progress: GameModeProgress) {
  setSystemState(state, GAME_MODE_STATE_KEY, { definition, progress })
}

export function withGameModeRuntime<TPlayer extends PlayerState<unknown>>(
  gameModes: ReadonlyMap<string, GameModeImplementation<GameModeDefinition, TPlayer>>,
): Record<string, unknown> {
  return { [GAME_MODE_RUNTIME_KEY.id]: gameModes }
}

export function hasGameModeRuntime(runtime: GameModeRuntime, kind: string): boolean {
  return getRuntimeSystem(runtime.systems, GAME_MODE_RUNTIME_KEY)?.has(kind) ?? false
}

function requireGameMode({ kind }: GameModeDefinition, runtime: GameModeRuntime): GameModeImplementation {
  const implementation = getRuntimeSystem(runtime.systems, GAME_MODE_RUNTIME_KEY)?.get(kind)
  if (!implementation) throw new Error(`Session does not provide game mode “${kind}”.`)
  return implementation
}

export function configureGameModeInput(gameMode: GameModeDefinition, inputReader: InputReaderDefinition, runtime: GameModeRuntime): GameModeInput {
  return requireGameMode(gameMode, runtime).configureInput?.(inputReader, gameMode) ?? { inputReader }
}

export function setupGameMode<TPlayer extends PlayerState<unknown>>(
  context: GameModeSetupContext<GameModeDefinition, TPlayer>,
  runtime: GameModeRuntime,
): GameModeProgress {
  const { attempts = 0, successes = 0, streak = 0 } = context.previous ?? {}
  return { ...requireGameMode(context.gameMode, runtime).setup(context), attempts, successes, streak }
}

export function updateGameMode<TPlayer extends PlayerState<unknown>>(state: SessionState<TPlayer>, events: EngineEvent[], runtime: GameModeRuntime) {
  const gameModeState = getGameModeState(state)
  if (!gameModeState) return
  requireGameMode(gameModeState.definition, runtime).update?.(state, events, gameModeState.definition)
}

export function evaluateGameMode<TPlayer extends PlayerState<unknown>>(
  state: SessionState<TPlayer>,
  { definition, progress }: GameModeState,
  events: EngineEvent[],
  runtime: GameModeRuntime & Pick<GameModeInput, 'inputReader'>,
): GameModeProgress {
  return requireGameMode(definition, runtime).evaluate(state, progress, events, definition, { inputReader: runtime.inputReader })
}

export function getGameModeCpuInput<TPlayer extends PlayerState<unknown>>(
  state: SessionState<TPlayer>,
  playerId: string,
  input: PlayerInputFrame,
  runtime: GameModeRuntime,
): PlayerInputFrame {
  const gameModeState = getGameModeState(state)
  if (!gameModeState) return input
  const { definition } = gameModeState
  return requireGameMode(definition, runtime).getCpuInput?.(state, playerId, input, definition) ?? input
}
