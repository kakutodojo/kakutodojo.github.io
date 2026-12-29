import {
  DEFAULT_EXTENSION_ID,
  DEFAULT_INPUT_HISTORY_LIMIT,
  ENGINE_EVENT_TYPE,
  NEUTRAL_INPUT,
  updateInput,
  type DirectionalAxisInput,
  type DirectionalInputDefinition,
  type DirectionalInputStrategy,
  type EngineEvent,
  type ExtensionRegistry,
  type InputReaderDefinition,
  type InputReaderMetadata,
  type InputReaderStrategy,
  type PlayerInputFrame,
  type PlayerState,
  type SessionState,
} from '@/engine'
import { createRandomState } from '@/engine/random'
import {
  configureOutcomeReset,
  isAttemptOpen,
  isAttemptResetDue,
  isOutcome,
} from '@/engine/systems/game-modes/attempt-lifecycle'
import {
  configureGameModeInput,
  evaluateGameMode,
  getGameModeState,
  hasGameModeRuntime,
  setGameModeState,
  setupGameMode,
  updateGameMode,
} from '@/engine/systems/game-modes/dispatch'
import { FREE_PRACTICE_GAME_MODE } from '@/engine/systems/game-modes/free-practice'
import { getConfiguredGameModes } from '@/engine/systems/game-modes/system'
import {
  GAME_MODE_END_BEHAVIOR,
  type GameModeDefinition,
  type GameModeInput,
  type GameModeSessionOptions,
  type OutcomeResetFrames,
} from '@/engine/systems/game-modes/types'
import { validateSessionDefinition, type SessionDefinition } from './game-definition'
import {
  delayInput,
  forgetRecognizedCommands,
  getRecognizedCommands,
  keepRecognizedCommands,
  type SessionInputFrame,
} from './session-input'
import type { EngineSystemRegistry } from './system'

export const DEFAULT_GAME_MODE_OPTIONS: GameModeSessionOptions = {
  endBehavior: GAME_MODE_END_BEHAVIOR.REPEAT,
  lockControlsOnOutcome: true,
}

type DirectionalLayout = DirectionalInputDefinition<DirectionalAxisInput<string>>

export type SessionGame<TPlayer extends PlayerState<unknown>, TLayout extends DirectionalLayout = DirectionalInputDefinition> = {
  createPlayer: (id: string, facing: TPlayer['facing']) => TPlayer
  directionalInput: ExtensionRegistry<DirectionalInputStrategy<TPlayer, TLayout>>
  directionalLayout: TLayout
  inputReader: ExtensionRegistry<InputReaderStrategy<TPlayer>, InputReaderMetadata<TPlayer['facing']>>
  systems: EngineSystemRegistry<TPlayer>
}

type SessionRuntime<TPlayer extends PlayerState<unknown> = PlayerState> = {
  resolveDirection: (input: PlayerInputFrame, player: TPlayer, tick: number) => ReturnType<DirectionalInputStrategy<TPlayer>>
  readInput: InputReaderStrategy<TPlayer>
  inputReader: InputReaderDefinition
  inputDelayFrames: number
  inputHistoryLimit: number
  inputRunHistoryLimit?: number
  outcomeResetFrames?: OutcomeResetFrames
  systems: Record<string, unknown>
}

type Session<TPlayer extends PlayerState<unknown> = PlayerState> = {
  state: SessionState<TPlayer>
  runtime: SessionRuntime<TPlayer>
}

function selectGameMode(
  gameModeId: string | undefined,
  systemConfigs: Record<string, unknown> | undefined,
  systems: Record<string, unknown>,
): GameModeDefinition | undefined {
  const builtIn = hasGameModeRuntime({ systems }, FREE_PRACTICE_GAME_MODE.kind) ? FREE_PRACTICE_GAME_MODE : undefined
  if (gameModeId === undefined) return builtIn
  const gameMode = getConfiguredGameModes(systemConfigs).find(({ id }) => id === gameModeId)
    ?? (gameModeId === builtIn?.id ? builtIn : undefined)
  if (!gameMode) throw new Error(`Unknown game mode “${gameModeId}”.`)
  return gameMode
}

function getHistoryLimit(
  configured: number | undefined,
  { inputReader, historyFrames = 0 }: GameModeInput,
  metadata: Pick<InputReaderMetadata, 'getRequiredHistoryFrames'> | undefined,
): number {
  return Math.max(configured ?? 0, historyFrames, metadata?.getRequiredHistoryFrames?.(inputReader) ?? DEFAULT_INPUT_HISTORY_LIMIT)
}

export function createSession<TPlayer extends PlayerState<unknown>, TLayout extends DirectionalLayout>(
  game: SessionGame<TPlayer, TLayout>,
  definition: SessionDefinition<TPlayer['facing']>,
  seed: number,
): Session<TPlayer> {
  validateSessionDefinition(definition)
  const { engine } = definition
  const directionalInputKind = engine.directionalInputKind ?? DEFAULT_EXTENSION_ID
  game.directionalInput.validateSelection(directionalInputKind, 'engine.directionalInputKind')
  game.inputReader.validateSelection(engine.inputReader.kind, 'engine.inputReader')
  const directionalInput = game.directionalInput.require(directionalInputKind)
  const metadata = game.inputReader.getMetadata(engine.inputReader.kind)

  const players = definition.players.map(({ id, facing }) => game.createPlayer(id, facing))
  const systems = game.systems.resolve(engine.systems, players)
  const gameMode = selectGameMode(definition.gameModeId, engine.systems, systems)
  const input = gameMode ? configureGameModeInput(gameMode, engine.inputReader, { systems }) : { inputReader: engine.inputReader }
  const state: SessionState<TPlayer> = { tick: 0, seed, randomState: createRandomState(seed), players }
  if (gameMode) {
    setGameModeState(state, gameMode, setupGameMode({ gameMode, players, startTick: state.tick + 1, inputReader: input.inputReader }, { systems }))
  }
  return {
    state,
    runtime: {
      resolveDirection: (frame, player, tick) => directionalInput(frame, player, game.directionalLayout, tick),
      readInput: game.inputReader.require(engine.inputReader.kind),
      inputReader: input.inputReader,
      inputDelayFrames: definition.inputDelayFrames ?? engine.inputDelayFrames ?? 0,
      inputHistoryLimit: getHistoryLimit(engine.inputHistoryLimit, input, metadata),
      inputRunHistoryLimit: engine.inputRunHistoryLimit,
      outcomeResetFrames: engine.outcomeResetFrames,
      systems,
    },
  }
}

function resetAttemptIfDue<TPlayer extends PlayerState<unknown>>(state: SessionState<TPlayer>, runtime: SessionRuntime<TPlayer>) {
  const gameModeState = getGameModeState(state)
  if (!gameModeState || !isAttemptResetDue(gameModeState.progress, state.tick)) return
  const { definition: gameMode, progress: previous } = gameModeState
  const progress = setupGameMode({ gameMode, players: state.players, startTick: state.tick, inputReader: runtime.inputReader, previous }, runtime)
  setGameModeState(state, gameMode, progress)
  forgetRecognizedCommands(state)
}

function evaluateAttempt<TPlayer extends PlayerState<unknown>>(
  state: SessionState<TPlayer>,
  runtime: SessionRuntime<TPlayer>,
  events: EngineEvent[],
  options: GameModeSessionOptions,
) {
  const gameModeState = getGameModeState(state)
  if (!gameModeState) return
  const previousStatus = gameModeState.progress.status
  const progress = evaluateGameMode(state, gameModeState, events, runtime)
  configureOutcomeReset(progress, previousStatus, state, options, runtime.outcomeResetFrames)
  setGameModeState(state, gameModeState.definition, progress)
}

function recordPlayerInput<TPlayer extends PlayerState<unknown>>(
  state: SessionState<TPlayer>,
  runtime: SessionRuntime<TPlayer>,
  player: TPlayer,
  inputs: Readonly<Record<string, SessionInputFrame>>,
): PlayerInputFrame {
  const rawInput = delayInput(state, player.id, inputs[player.id] ?? NEUTRAL_INPUT, runtime.inputDelayFrames)
  const input = { ...rawInput, ...runtime.resolveDirection(rawInput, player, state.tick) }
  updateInput(player, input, state.tick, runtime.inputHistoryLimit, runtime.inputRunHistoryLimit)
  return input
}

export function recordSessionInputDraft<TPlayer extends PlayerState<unknown>>(
  state: SessionState<TPlayer>,
  runtime: SessionRuntime<TPlayer>,
  inputs: Readonly<Record<string, SessionInputFrame>>,
) {
  state.tick += 1
  for (const player of state.players) recordPlayerInput(state, runtime, player, inputs)
}

export function stepSessionDraft<TPlayer extends PlayerState<unknown>>(
  state: SessionState<TPlayer>,
  runtime: SessionRuntime<TPlayer>,
  inputs: Readonly<Record<string, SessionInputFrame>>,
  options: GameModeSessionOptions = DEFAULT_GAME_MODE_OPTIONS,
): EngineEvent[] {
  const events: EngineEvent[] = []
  state.tick += 1
  const { tick } = state
  resetAttemptIfDue(state, runtime)
  const progress = getGameModeState(state)?.progress
  const isReading = !progress || (isAttemptOpen(progress, tick) && !(options.lockControlsOnOutcome && isOutcome(progress)))

  for (const player of state.players) {
    const input = recordPlayerInput(state, runtime, player, inputs)
    if (!isReading) continue
    const { recognized } = runtime.readInput(runtime.inputReader, player, input, {
      tick,
      minSampleTick: progress?.attemptStartedAtTick,
      recognized: getRecognizedCommands(state, player.id),
    })
    for (const command of recognized) events.push({ type: ENGINE_EVENT_TYPE.COMMAND, tick, playerId: player.id, command })
    keepRecognizedCommands(state, player, recognized)
  }

  updateGameMode(state, events, runtime)
  evaluateAttempt(state, runtime, events, options)
  return events
}
