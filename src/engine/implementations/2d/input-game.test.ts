import { describe, expect, expectTypeOf, it, vi } from 'vitest'
import {
  AXIS_NEGATIVE,
  AXIS_POSITIVE,
  BUTTON_EDGE,
  createPlayerState,
  ENGINE_EVENT_TYPE,
  INPUT_EDGE_KIND,
  INPUT_EDGE_SOURCE,
  NEUTRAL_INPUT,
  updateInput,
  type EngineEvent,
  type PlayerInputFrame,
  type PlayerState,
  type RecognizedCommand,
  type SessionState,
} from '@/engine'
import { createSession, DEFAULT_GAME_MODE_OPTIONS, stepSessionDraft } from '@/engine/loading/session'
import type { EngineGameDefinition, SessionDefinition } from '@/engine/loading/game-definition'
import { getRecognizedCommands } from '@/engine/loading/session-input'
import { adaptGameModeImplementation } from '@/engine/systems/game-modes/adapter'
import { GAME_MODES_SYSTEM_ID, getGameModeState, setupGameMode, withGameModeRuntime } from '@/engine/systems/game-modes/dispatch'
import { createFreePracticeGameMode, FREE_PRACTICE_GAME_MODE } from '@/engine/systems/game-modes/free-practice'
import { createGameModeRegistry, type GameModeRegistry } from '@/engine/systems/game-modes/system'
import type { GameModeDefinition, GameModeImplementation } from '@/engine/systems/game-modes/types'
import { createInputExerciseGameMode, type AttemptReport } from '../game-modes/input-exercise'
import { EARLY_INPUTS, INPUT_EXERCISE_GAME_MODE_KIND, type InputExerciseGameModeDefinition } from '../game-modes/input-exercise-goal'
import { DIRECTION_AXIS, type SignFacing } from './directions'
import { createInputGame } from './input-game'
import { BUTTON_TRIGGER_KIND, SEQUENCE_COMMAND_KIND, type SequenceCommand } from './sequence/command'
import { createSequenceInputReader, SEQUENCE_INPUT_READER_ID, sequenceInputReaderMetadata } from './sequence/composition'
import { TEST_READER_CONFIG } from './sequence/test-harness'

type InputPlayer = PlayerState<SignFacing>

const PLAYER_ONE = 'p1'
const PLAYER_TWO = 'p2'
const SEED = 1
const FIXED_RESET_FRAMES = 5
const PRESS_P: PlayerInputFrame = { direction: {}, held: ['P'], pressed: ['P'], released: [] }
const RELEASE_P: PlayerInputFrame = { direction: {}, held: [], pressed: [], released: ['P'] }

function createButton(button: string): SequenceCommand {
  return { id: button, kind: SEQUENCE_COMMAND_KIND, stages: [{ buttons: [{ groups: [[button]], trigger: { kind: BUTTON_TRIGGER_KIND.PRESS } }] }] }
}

const inputReader = { id: 'reader', kind: SEQUENCE_INPUT_READER_ID, config: TEST_READER_CONFIG, commands: [createButton('P'), createButton('K')] }

const EXERCISE: InputExerciseGameModeDefinition = {
  id: 'press-p',
  kind: INPUT_EXERCISE_GAME_MODE_KIND,
  name: 'Press P',
  description: '',
  countdownFrames: 2,
  goal: { move: createButton('P') },
}

function createDefinition(
  engine: Partial<EngineGameDefinition> = {},
  session: Partial<SessionDefinition<SignFacing>> = {},
): SessionDefinition<SignFacing> {
  return {
    engine: { inputReader, systems: { [GAME_MODES_SYSTEM_ID]: { definitions: [EXERCISE] } }, ...engine },
    players: [{ id: PLAYER_ONE, facing: AXIS_POSITIVE }, { id: PLAYER_TWO, facing: AXIS_NEGATIVE }],
    ...session,
  }
}

function getCommands(events: readonly EngineEvent[]) {
  return events.flatMap((event) => event.type === ENGINE_EVENT_TYPE.COMMAND ? [[event.playerId, event.command.commandId, event.tick]] : [])
}

function getResetDelay(outcomeResetFrames: EngineGameDefinition['outcomeResetFrames'], seed = SEED) {
  const { state, runtime } = createSession(createInputGame(), createDefinition({ outcomeResetFrames }, { gameModeId: EXERCISE.id }), seed)
  for (const frame of [NEUTRAL_INPUT, NEUTRAL_INPUT, PRESS_P, RELEASE_P, NEUTRAL_INPUT]) stepSessionDraft(state, runtime, { [PLAYER_ONE]: frame })
  const resetAtTick = getGameModeState(state)?.progress.resetAtTick
  return resetAtTick === undefined ? undefined : resetAtTick - state.tick
}

describe('an input-only session', () => {
  it('reads every player in free practice', () => {
    const { state, runtime } = createSession(createInputGame(), createDefinition(), 7)
    const events = [
      ...stepSessionDraft(state, runtime, { [PLAYER_ONE]: PRESS_P }),
      ...stepSessionDraft(state, runtime, { [PLAYER_ONE]: RELEASE_P, [PLAYER_TWO]: PRESS_P }),
      ...stepSessionDraft(state, runtime, {}),
    ]
    expect(getCommands(events)).toEqual([['p1', 'P', 1], ['p2', 'P', 2]])
    expect(state).toMatchObject({ tick: 3, seed: 7 })
    expect(getGameModeState(state)?.definition).toBe(FREE_PRACTICE_GAME_MODE)
  })

  it('runs without any game mode', () => {
    const { state, runtime } = createSession(createInputGame(), createDefinition({ systems: undefined }), SEED)
    expect(getCommands(stepSessionDraft(state, runtime, { [PLAYER_ONE]: PRESS_P }))).toEqual([['p1', 'P', 1]])
    expect(getGameModeState(state)).toBeUndefined()
  })

  it('keeps the recognized commands no longer than the history', () => {
    const { state, runtime } = createSession(createInputGame(), createDefinition(), SEED)
    const pressAndRelease = [PRESS_P, RELEASE_P]
    for (let press = 0; press < runtime.inputHistoryLimit; press += 1) {
      for (const frame of pressAndRelease) stepSessionDraft(state, runtime, { [PLAYER_ONE]: frame })
    }
    expect(getRecognizedCommands(state, PLAYER_ONE)).toHaveLength(Math.floor(runtime.inputHistoryLimit / pressAndRelease.length))
  })

  it('forgets commands that left the history without a new one', () => {
    const { state, runtime } = createSession(createInputGame(), createDefinition(), SEED)
    stepSessionDraft(state, runtime, { [PLAYER_ONE]: PRESS_P })
    expect(getRecognizedCommands(state, PLAYER_ONE)).toHaveLength(1)
    for (let frame = 0; frame <= runtime.inputHistoryLimit; frame += 1) stepSessionDraft(state, runtime, {})
    expect(getRecognizedCommands(state, PLAYER_ONE)).toEqual([])
  })

  it('selects free practice by its id', () => {
    const { state } = createSession(createInputGame(), createDefinition({}, { gameModeId: FREE_PRACTICE_GAME_MODE.id }), SEED)
    expect(getGameModeState(state)?.definition).toBe(FREE_PRACTICE_GAME_MODE)
  })

  it('fills in a missing outcome reset with the default', () => {
    expect(getResetDelay({ success: FIXED_RESET_FRAMES })).toBe(FIXED_RESET_FRAMES)
    expect(getResetDelay({ failure: FIXED_RESET_FRAMES })).toBe(getResetDelay(undefined))
  })

  it('draws ranged outcome resets inclusively from the session seed and rejects invalid bounds', () => {
    const sampleSize = 40
    const inclusiveRange = { min: 5, max: 7 }
    const seeds = Array.from({ length: sampleSize }, (_, index) => index + 1)
    expect(new Set(seeds.map((seed) => getResetDelay({ success: inclusiveRange }, seed)))).toEqual(new Set([5, 6, 7]))

    const repeatSeed = 17
    const wideRange = { min: 5, max: 20 }
    expect(getResetDelay({ success: wideRange }, repeatSeed)).toBe(getResetDelay({ success: wideRange }, repeatSeed))
    expect(getResetDelay({ success: { min: FIXED_RESET_FRAMES, max: FIXED_RESET_FRAMES } }, repeatSeed)).toBe(FIXED_RESET_FRAMES)
    expect(() => createSession(createInputGame(), createDefinition({ outcomeResetFrames: { success: { min: 0, max: 5 } } }), SEED)).toThrow()
    expect(() => createSession(createInputGame(), createDefinition({ outcomeResetFrames: { success: { min: 8, max: 5 } } }), SEED)).toThrow()
  })

  it.each([
    ['min', { max: FIXED_RESET_FRAMES }],
    ['max', { min: FIXED_RESET_FRAMES }],
    ['min', {}],
  ])('rejects an outcome reset range without its %s', (missing, range) => {
    const outcomeResetFrames = { success: range } as EngineGameDefinition['outcomeResetFrames']
    expect(() => createSession(createInputGame(), createDefinition({ outcomeResetFrames }), SEED)).toThrow(`“engine.outcomeResetFrames.success.${missing}”`)
  })

  it('delays a frame the host reuses', () => {
    const { state, runtime } = createSession(createInputGame(), createDefinition({ inputDelayFrames: 2 }), SEED)
    const frame: PlayerInputFrame = { direction: {}, held: ['P'], pressed: ['P'], released: [] }
    const events = stepSessionDraft(state, runtime, { [PLAYER_ONE]: frame })
    frame.held.length = 0
    frame.pressed.length = 0
    for (let step = 0; step < 3; step += 1) events.push(...stepSessionDraft(state, runtime, { [PLAYER_ONE]: frame }))
    expect(getCommands(events)).toEqual([['p1', 'P', 3]])
  })

  it('delays input by the game default or the session override', () => {
    const getPressTick = (session: Partial<SessionDefinition<SignFacing>>) => {
      const { state, runtime } = createSession(createInputGame(), createDefinition({ inputDelayFrames: 2 }, session), SEED)
      const events = [PRESS_P, RELEASE_P, NEUTRAL_INPUT, NEUTRAL_INPUT, NEUTRAL_INPUT].flatMap((frame) => stepSessionDraft(state, runtime, { [PLAYER_ONE]: frame }))
      return getCommands(events)[0]?.[2]
    }
    expect(getPressTick({})).toBe(3)
    expect(getPressTick({ inputDelayFrames: 0 })).toBe(1)
  })

  it('fills in the sampled tick and keeps the host timing', () => {
    const { state, runtime } = createSession(createInputGame(), createDefinition({}, { inputDelayFrames: 1 }), SEED)
    const timing = { sampledAtMs: 16, edges: [] }
    stepSessionDraft(state, runtime, { [PLAYER_ONE]: { ...PRESS_P, timing } })
    stepSessionDraft(state, runtime, {})
    expect(state.players[0]?.inputHistory.at(-1)).toMatchObject({ tick: 2, pressed: ['P'], timing: { ...timing, sampledTick: 1 } })
  })

  it('uses the layout of the game for play and for the report', () => {
    const rightControl = 'd'
    const downControl = 's'
    const game = createInputGame({
      directionalLayout: {
        [DIRECTION_AXIS.HORIZONTAL]: { positiveControl: rightControl, negativeControl: 'a' },
        [DIRECTION_AXIS.VERTICAL]: { positiveControl: 'w', negativeControl: downControl },
      },
    })
    const { state, runtime } = createSession(game, createDefinition({}, { gameModeId: EXERCISE.id }), SEED)
    const control = { input: downControl, inputKind: INPUT_EDGE_KIND.CONTROL, source: INPUT_EDGE_SOURCE.EVENT }
    const timing = {
      sampledAtMs: 48,
      edges: [{ ...control, change: BUTTON_EDGE.PRESS, timeMs: 40 }, { ...control, change: BUTTON_EDGE.RELEASE, timeMs: 44 }],
    }
    const holdRight = { ...RELEASE_P, directionalButtons: { held: [rightControl], pressed: [rightControl], released: [] } }
    for (const frame of [NEUTRAL_INPUT, NEUTRAL_INPUT, { ...PRESS_P, timing }, holdRight, NEUTRAL_INPUT, NEUTRAL_INPUT, NEUTRAL_INPUT]) {
      stepSessionDraft(state, runtime, { [PLAYER_ONE]: frame })
    }
    expect(state.players[0]?.inputHistory[3]?.direction).toMatchObject({ [DIRECTION_AXIS.HORIZONTAL]: AXIS_POSITIVE })
    const [result] = game.getExerciseState(getGameModeState(state)!.progress)?.results ?? []
    expect(result?.report?.unseenInputs).toEqual([{ input: 'down', inputKind: 'control', tick: 3, durationMs: 4 }])
  })

  it('analyzes a frame once, even when the attempt ends on it', () => {
    const reader = createSequenceInputReader()
    const analyze = vi.fn(reader.analyze)
    const drill = { ...EXERCISE, countdownFrames: 0, timeoutFrames: 3, goal: { ...EXERCISE.goal, earlyInputs: EARLY_INPUTS.FAIL } }
    const definition = createDefinition({ systems: { [GAME_MODES_SYSTEM_ID]: { definitions: [drill] } } }, { gameModeId: EXERCISE.id })
    const { state, runtime } = createSession(createInputGame({ reader: { ...reader, analyze } }), definition, SEED)
    const walk: PlayerInputFrame = { ...NEUTRAL_INPUT, direction: { [DIRECTION_AXIS.HORIZONTAL]: AXIS_POSITIVE } }
    for (let frame = 0; frame < 3; frame += 1) stepSessionDraft(state, runtime, { [PLAYER_ONE]: walk })
    expect(getGameModeState(state)?.progress.status).toBe('failure')
    expect(analyze.mock.calls.map(([, , , { tick }]) => tick)).toEqual([1, 2, 3])
  })

  it('reads input after an outcome only when controls stay unlocked', () => {
    const count = (lockControlsOnOutcome: boolean) => {
      const { state, runtime } = createSession(createInputGame(), createDefinition({}, { gameModeId: EXERCISE.id }), SEED)
      const frames = [NEUTRAL_INPUT, NEUTRAL_INPUT, PRESS_P, RELEASE_P, NEUTRAL_INPUT, PRESS_P, RELEASE_P]
      const events = frames.flatMap((frame) => stepSessionDraft(state, runtime, { [PLAYER_ONE]: frame }, { ...DEFAULT_GAME_MODE_OPTIONS, lockControlsOnOutcome }))
      expect(state.players[0]?.inputHistory.at(-2)?.pressed).toEqual(['P'])
      return getCommands(events).length
    }
    expect(count(true)).toBe(1)
    expect(count(false)).toBe(2)
  })

  it('rejects invalid definitions', () => {
    const create = (...args: Parameters<typeof createDefinition>) => () => createSession(createInputGame(), createDefinition(...args), SEED)
    expect(create({ inputDelayFrames: -1 })).toThrow('engine.inputDelayFrames')
    expect(create({}, { inputDelayFrames: 0.5 })).toThrow('inputDelayFrames')
    expect(create({}, { gameModeId: 'unknown' })).toThrow('Unknown game mode')
    expect(create({ systems: { blocking: {} } })).toThrow('Unknown engine system “blocking”')
    expect(create({ inputReader: { ...inputReader, kind: 'unknown' } })).toThrow('unknown input-reader')
    expect(create({ systems: { [GAME_MODES_SYSTEM_ID]: { definitions: [EXERCISE, EXERCISE] } } })).toThrow('duplicate id “press-p”')
    expect(create({}, { players: [{ id: PLAYER_ONE, facing: AXIS_POSITIVE }, { id: PLAYER_ONE, facing: AXIS_POSITIVE }] })).toThrow('unique')
  })
})

describe('game mode contract', () => {
  const { gameModes } = createInputGame()
  const definitions: [GameModeDefinition, string][] = [[FREE_PRACTICE_GAME_MODE, 'ready'], [EXERCISE, 'success']]

  it.each(definitions)('runs $kind on a bare input session', (gameMode, finalStatus) => {
    const implementation = gameModes.require(gameMode.kind)
    const player = createPlayerState<SignFacing>(PLAYER_ONE, AXIS_POSITIVE)
    const state: SessionState<InputPlayer> = { tick: 0, seed: SEED, randomState: [], players: [player] }
    const input = implementation.configureInput?.(inputReader, gameMode) ?? { inputReader }
    const runtime = { systems: withGameModeRuntime(new Map([[gameMode.kind, implementation]])) }
    let progress = setupGameMode({ gameMode, players: state.players, startTick: 1, inputReader: input.inputReader }, runtime)
    const command: RecognizedCommand = { commandId: 'P', tick: 3, matched: [] }
    for (const frame of [NEUTRAL_INPUT, NEUTRAL_INPUT, PRESS_P, RELEASE_P, NEUTRAL_INPUT]) {
      state.tick += 1
      updateInput(player, frame, state.tick)
      const events: EngineEvent[] = frame === PRESS_P ? [{ type: ENGINE_EVENT_TYPE.COMMAND, tick: state.tick, playerId: PLAYER_ONE, command }] : []
      progress = implementation.evaluate(state, progress, events, gameMode, input)
    }
    expect(progress.status).toBe(finalStatus)
  })
})

describe('game mode registration', () => {
  type FighterPlayer = InputPlayer & { health: number }

  it('accepts generic modes for an extended player and rejects fighter-only modes elsewhere', () => {
    const fighterModes = createGameModeRegistry<FighterPlayer>()
    const exercise = createInputExerciseGameMode<FighterPlayer>({ reader: sequenceInputReaderMetadata })
    fighterModes.register(EXERCISE.kind, adaptGameModeImplementation(exercise.implementation, EXERCISE.kind))
    fighterModes.register(FREE_PRACTICE_GAME_MODE.kind, createFreePracticeGameMode())
    expect(fighterModes.has(EXERCISE.kind)).toBe(true)

    type FighterOnlyMode = GameModeImplementation<GameModeDefinition, FighterPlayer>
    expectTypeOf<FighterOnlyMode>().not.toExtend<Parameters<GameModeRegistry<InputPlayer>['register']>[1]>()
  })
})

describe('an input exercise without an analyzer', () => {
  const { implementation } = createInputExerciseGameMode<InputPlayer, AttemptReport>({ reader: sequenceInputReaderMetadata })
  const players = [createPlayerState<SignFacing>(PLAYER_ONE, AXIS_POSITIVE)]
  const setup = (overrides: Partial<InputExerciseGameModeDefinition>) => () => (
    implementation.setup({ gameMode: { ...EXERCISE, ...overrides }, players, startTick: 1, inputReader })
  )

  it('rejects goals that need one', () => {
    const { move } = EXERCISE.goal
    expect(setup({})).not.toThrow()
    expect(setup({ goal: { move, earlyInputs: EARLY_INPUTS.ALLOW } })).not.toThrow()
    expect(setup({ goal: { move, input: move } })).toThrow('needs an input analyzer')
    expect(setup({ goal: { move, minScore: 1 } })).toThrow('needs an input analyzer')
    expect(setup({ goal: { move, minScore: 0 } })).not.toThrow()
    expect(setup({ goal: { move, excludedInputs: [move] } })).toThrow('needs an input analyzer')
    expect(setup({ goal: { move, excludedInputs: [] } })).not.toThrow()
    expect(setup({ goal: { move, earlyInputs: EARLY_INPUTS.FAIL } })).toThrow('needs an input analyzer')
  })

  it('rejects unusable settings', () => {
    expect(setup({ playerId: 'p9' })).toThrow('Unknown input exercise player')
    expect(setup({ reps: 0 })).toThrow('“reps”')
    expect(setup({ countdownFrames: 1.5 })).toThrow('“countdownFrames”')
  })
})
