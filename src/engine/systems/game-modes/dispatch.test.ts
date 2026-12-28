import { describe, expect, it } from 'vitest'
import { DEFAULT_EXTENSION_ID, ENGINE_EVENT_TYPE, NEUTRAL_INPUT, type EngineEvent, type SessionState } from '@/engine'
import { adaptGameModeImplementation } from './adapter'
import { createAttemptProgress } from './attempt-lifecycle'
import { evaluateGameMode, GAME_MODES_SYSTEM_ID, getGameModeCpuInput, getGameModeState, setGameModeState, setupGameMode, updateGameMode, withGameModeRuntime } from './dispatch'
import { createFreePracticeGameMode, FREE_PRACTICE_GAME_MODE } from './free-practice'
import { createGameModeRegistry, createGameModesSystem, getConfiguredGameModes } from './system'
import { GAME_MODE_STATUS, type GameModeDefinition, type GameModeImplementation } from './types'

const REACTION_KIND = 'reaction'
const CPU_PLAYER_ID = 'cpu'
const CONFIG_SOURCE = `systems.${GAME_MODES_SYSTEM_ID}`
const inputReader = { id: 'reader', kind: DEFAULT_EXTENSION_ID, commands: [] }

type ReactionDefinition = GameModeDefinition & { kind: typeof REACTION_KIND; button: string }

const reactionGameMode: GameModeImplementation<ReactionDefinition> = {
  setup: ({ gameMode, startTick }) => createAttemptProgress(`Press ${gameMode.button}.`, startTick),
  update: (state, events, gameMode) => {
    events.push({ type: ENGINE_EVENT_TYPE.COMMAND, tick: state.tick, playerId: CPU_PLAYER_ID, command: { commandId: gameMode.button, tick: state.tick, matched: [] } })
  },
  getCpuInput: (_state, playerId, input, gameMode) => playerId === CPU_PLAYER_ID ? { ...input, pressed: [gameMode.button] } : input,
  evaluate: (_state, current, events, gameMode) => (
    events.some((event) => event.type === ENGINE_EVENT_TYPE.COMMAND && event.command.commandId === gameMode.button)
      ? { ...current, status: GAME_MODE_STATUS.SUCCESS }
      : current
  ),
}

const reaction: ReactionDefinition = { id: 'reflex', kind: REACTION_KIND, name: 'Reflex', description: '', button: 'LP' }
const runtime = {
  inputReader,
  systems: withGameModeRuntime(new Map([
    [REACTION_KIND, adaptGameModeImplementation(reactionGameMode, REACTION_KIND)],
    [FREE_PRACTICE_GAME_MODE.kind, createFreePracticeGameMode()],
  ])),
}

function createState(definition: GameModeDefinition): SessionState {
  const state: SessionState = { tick: 1, seed: 1, randomState: [], players: [] }
  setGameModeState(state, definition, setupGameMode({ gameMode: definition, players: [], startTick: 1, inputReader }, runtime))
  return state
}

function evaluate(state: SessionState, events: EngineEvent[]) {
  return evaluateGameMode(state, getGameModeState(state)!, events, runtime)
}

describe('game mode dispatch', () => {
  it('sends each phase to the implementation of the kind', () => {
    const state = createState(reaction)
    const events: EngineEvent[] = []
    expect(evaluate(state, events)).toMatchObject({ status: 'ready', message: 'Press LP.' })
    updateGameMode(state, events, runtime)
    expect(evaluate(state, events).status).toBe('success')
    expect(getGameModeCpuInput(state, CPU_PLAYER_ID, NEUTRAL_INPUT, runtime).pressed).toEqual(['LP'])
    expect(getGameModeCpuInput(state, 'p1', NEUTRAL_INPUT, runtime)).toBe(NEUTRAL_INPUT)
  })

  it('leaves free practice and sessions without a mode alone', () => {
    const state = createState(FREE_PRACTICE_GAME_MODE)
    const events: EngineEvent[] = []
    updateGameMode(state, events, runtime)
    expect(events).toEqual([])
    expect(evaluate(state, events).status).toBe('ready')
    expect(getGameModeCpuInput(state, CPU_PLAYER_ID, NEUTRAL_INPUT, runtime)).toBe(NEUTRAL_INPUT)
    updateGameMode({ tick: 1, seed: 1, randomState: [], players: [] }, events, runtime)
    expect(events).toEqual([])
  })

  it('starts the counters at zero and keeps them for the next attempt', () => {
    const context = { gameMode: reaction, players: [], startTick: 1, inputReader }
    const first = setupGameMode(context, runtime)
    expect(first).toMatchObject({ attempts: 0, successes: 0, streak: 0 })
    const previous = { ...first, attempts: 3, successes: 2, streak: 1, status: GAME_MODE_STATUS.SUCCESS }
    expect(setupGameMode({ ...context, previous }, runtime)).toMatchObject({ attempts: 3, successes: 2, streak: 1, status: 'ready' })
  })

  it('rejects a kind the session does not provide', () => {
    expect(() => createState({ ...reaction, kind: 'unknown' })).toThrow('does not provide game mode “unknown”')
    const adapted = adaptGameModeImplementation(reactionGameMode, REACTION_KIND)
    expect(() => adapted.setup({ gameMode: FREE_PRACTICE_GAME_MODE, players: [], startTick: 1, inputReader })).toThrow('received a “free-practice” definition')
  })
})

describe('game modes system', () => {
  const registry = createGameModeRegistry()
  registry.register(REACTION_KIND, adaptGameModeImplementation(reactionGameMode, REACTION_KIND))
  const system = createGameModesSystem(registry)

  it('validates the configured definitions', () => {
    expect(() => system.validateConfig({ definitions: [reaction] }, CONFIG_SOURCE)).not.toThrow()
    expect(() => system.validateConfig({ definitions: [{ ...reaction, kind: 'nope' }] }, CONFIG_SOURCE)).toThrow('unknown game-mode “nope”')
    expect(() => system.validateConfig({ definitions: [{ id: 'x' }] }, CONFIG_SOURCE)).toThrow('definitions[0]')
    expect(() => system.validateConfig({ definitions: {} }, CONFIG_SOURCE)).toThrow('must be an array')
    expect(() => system.validateConfig([], CONFIG_SOURCE)).toThrow('expected an object')
  })

  it('lists the configured definitions', () => {
    expect(getConfiguredGameModes({ [GAME_MODES_SYSTEM_ID]: { definitions: [reaction] } })).toEqual([reaction])
    expect(getConfiguredGameModes({ [GAME_MODES_SYSTEM_ID]: {} })).toEqual([])
    expect(getConfiguredGameModes(undefined)).toEqual([])
  })
})
