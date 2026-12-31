import { describe, expect, it } from 'vitest'
import {
  AXIS_POSITIVE,
  ENGINE_EVENT_TYPE,
  INPUT_EDGE_KIND,
  INPUT_EDGE_SOURCE,
  type CommandDefinition,
  type EngineEvent,
  type InputEdge,
} from '@/engine'
import { DIRECTION_STEP } from '@/engine/implementations/2d/directions'
import { createInputGame } from '@/engine/implementations/2d/input-game'
import { SEQUENCE_CHECK } from '@/engine/implementations/2d/sequence/checks'
import { SEQUENCE_INPUT_READER_ID } from '@/engine/implementations/2d/sequence/composition'
import type { SequenceReaderConfig } from '@/engine/implementations/2d/sequence/reader-config'
import { createFrameInputSource, parseFrames, TEST_READER_CONFIG } from '@/engine/implementations/2d/sequence/test-harness'
import { ATTEMPT_END_REASON, INPUT_EXERCISE_PHASE } from '@/engine/implementations/game-modes/input-exercise'
import { EARLY_INPUTS, INPUT_EXERCISE_GAME_MODE_KIND, type InputExerciseGameModeDefinition, type InputExerciseGoal } from '@/engine/implementations/game-modes/input-exercise-goal'
import { createSession, stepSessionDraft } from '@/engine/loading/session'
import { INPUT_GRADE } from '@/engine/observers/graders'
import { GRADE_DRIVER, summarizeExerciseAttempts } from '@/engine/observers/input-quality'
import { INPUT_PART } from '@/engine/observers/input-quality-parts'
import { GAME_MODES_SYSTEM_ID, getGameModeState } from '@/engine/systems/game-modes/dispatch'
import { moveInputToCommand, type MoveInputCommandOptions } from './move-input-to-command'

type Notation = string | [notation: string, options: MoveInputCommandOptions]

type ExerciseOptions = Omit<Partial<InputExerciseGameModeDefinition>, 'goal'> & Omit<InputExerciseGoal, 'move' | 'input'> & {
  input?: Notation
  buttons?: string[]
  commands?: CommandDefinition[]
  reader?: Partial<SequenceReaderConfig>
  delay?: number
}

type FrameTiming = { sampledAtMs: number; edges: InputEdge[] }
type TimedFrame = FrameTiming & { controls?: string[] }
const PLAYER = 'p1'
const OUTCOME_RESET_FRAMES = 5

function toCommand(notation: Notation) {
  return typeof notation === 'string' ? moveInputToCommand(notation) : moveInputToCommand(...notation)
}

function createExercise(move: Notation, options: ExerciseOptions = {}) {
  const { input, stages, minScore, earlyInputs, buttons = ['P', 'K'], commands = [], reader = {}, delay, ...settings } = options
  const definition: InputExerciseGameModeDefinition = {
    id: 'drill',
    kind: INPUT_EXERCISE_GAME_MODE_KIND,
    name: 'Drill',
    description: '',
    countdownFrames: 0,
    ...settings,
    goal: {
      move: toCommand(move),
      ...(input ? { input: toCommand(input) } : {}),
      ...(stages ? { stages } : {}),
      minScore,
      ...(earlyInputs ? { earlyInputs } : {}),
    },
  }
  const game = createInputGame()
  const { state, runtime } = createSession(game, {
    engine: {
      inputReader: { id: 'test', kind: SEQUENCE_INPUT_READER_ID, config: { ...TEST_READER_CONFIG, ...reader }, commands: [...buttons.map((button) => moveInputToCommand(button)), ...commands] },
      outcomeResetFrames: { failure: OUTCOME_RESET_FRAMES, success: OUTCOME_RESET_FRAMES },
      systems: { [GAME_MODES_SYSTEM_ID]: { definitions: [definition] } },
    },
    players: [{ id: PLAYER, facing: AXIS_POSITIVE }],
    gameModeId: definition.id,
    ...(delay === undefined ? {} : { inputDelayFrames: delay }),
  }, 1)
  const toInput = createFrameInputSource()
  const events: EngineEvent[] = []
  const getProgress = () => getGameModeState(state)!.progress
  const getState = () => game.getExerciseState(getProgress())!
  return {
    state,
    runtime,
    events,
    getProgress,
    getState,
    run(frames: string, timings: TimedFrame[] = []) {
      for (const [index, frame] of parseFrames(frames).entries()) {
        const timed = timings[index]
        const timing: FrameTiming | undefined = timed && { sampledAtMs: timed.sampledAtMs, edges: timed.edges }
        events.push(...stepSessionDraft(state, runtime, { [PLAYER]: {
          ...toInput(frame, AXIS_POSITIVE),
          ...(timed?.controls ? { directionalButtons: { held: timed.controls, pressed: [], released: [] } } : {}),
          ...(timing ? { timing } : {}),
        } }))
      }
      return getState().results.at(-1)
    },
  }
}

function getMoves(events: readonly EngineEvent[]) {
  return events.flatMap((event) => event.type === ENGINE_EVENT_TYPE.COMMAND ? [[event.command.commandId, event.tick]] : [])
}

describe('what ends an attempt', () => {
  it('succeeds when the goal comes out and keeps the tick of the move', () => {
    const exercise = createExercise('236P')
    expect(exercise.run('2 3 6+P')).toBeUndefined()
    expect(exercise.getState().phase).toBe(INPUT_EXERCISE_PHASE.READING)
    expect(exercise.run('5*2')).toMatchObject({ success: true, reason: 'success', tick: 3, frames: 3 })
    expect(exercise.events.at(-1)).toEqual({ type: ENGINE_EVENT_TYPE.ATTEMPT_ENDED, tick: 5, playerId: PLAYER, success: true, reason: 'success' })
  })

  it('ends as a wrong move and explains it', () => {
    const result = createExercise('236P', { reader: { lateButtonFrames: 8 } }).run('2 3 6 5*10 5+P 5*3')
    expect(result).toMatchObject({ reason: 'wrong-move', command: { commandId: 'P' } })
    expect(result?.report?.analysis.missed).toMatchObject([{ check: 'button-window', actual: 11, allowed: 8 }])
    expect(result?.report?.grade).toBeUndefined()
  })

  it('lets the moves on the way pass', () => {
    const exercise = createExercise('LP > LP > 6LK > HP', { buttons: ['LP', 'LK', 'HP'] })
    expect(exercise.run('5+LP 5-LP 5+LP 6-LP 6+LK 5-LK 5+HP 5*2')).toMatchObject({ success: true, tick: 7 })
    expect(getMoves(exercise.events).map(([id]) => id)).toEqual(['LP', 'LP', 'LP > LP > 6LK > HP#3', 'LP > LP > 6LK > HP'])

    const wrong = createExercise('LP > LP > 6LK > HP', { buttons: ['LP', 'LK', 'HP'] })
    expect(wrong.run('5+LP 5-LP 5+HP 5*2')).toMatchObject({ reason: 'wrong-move', command: { commandId: 'HP' } })
  })

  it('lets a generic button match the plain buttons it stands for', () => {
    const buttonAliases = { P: ['LP', 'MP'] }
    const exercise = createExercise(['P > P > K', { buttonAliases }], { buttons: ['LP', 'MP', 'K'] })
    expect(exercise.run('5+LP 5-LP 5+MP 5-MP 5+K 5*2')).toMatchObject({ success: true })
  })

  it('allows pressing a button the target later holds or releases', () => {
    expect(createExercise('236]P[').run('5+P 2 3 6-P 5*2')).toMatchObject({ success: true })
    expect(createExercise(['236[P]', { holdDurations: 5 }]).run('2 3 6+P 6*5 6-P 5*2')).toMatchObject({ success: true })
    expect(createExercise('236]P[').run('5+K 5*2')).toMatchObject({ reason: 'wrong-move' })
  })

  it('lets a button be let go or pressed again after a stage that holds or releases it', () => {
    const run = (move: Notation, frames: string) => createExercise(move, { buttons: ['A', 'B', 'C', 'D'] }).run(`${frames} 5*3`)
    const accepted: [Notation, string[]][] = [
      ['[A] > ]A[ > 236A > B', ['5+A 5*3 5-A 2 3 6+A 5-A 5+B', '5+A 5*3 5-A 2 3 6+A 5-A+B', '5+A 5*3 5-A 2 3 6+A 5+B']],
      ['[A] > ]A[ > 236A > B > C', ['5+A 5*3 5-A 2 3 6+A 5+B 5-A 5+C', '5+A 5*3 5-A 2 3 6+A 5-A+B 5+C']],
      ['[A] > ]A[ > A > B > C', ['5+A 5*3 5-A 5+A 5-A 5+B 5+C', '5+A 5*3 5-A 5+A 5+B 5-A 5+C']],
      [['[A] > ]A[ > A > B > C', { holdDurations: [5] }], ['5+A 5*5 5-A 5+A 5*8 5-A 5+B 5+C']],
      ['A > [A] > ]A[ > B > C', ['5+A 5-A 5+A 5*3 5-A 5+B 5+C']],
      ['[A] > B > A > C > D', ['5+A 5*3 5-A 5+B 5+A 5-A 5+C 5+D']],
      ['[A] > 236]A[ > C > B', ['5+A 5*3 2 3 6-A 5*10 5+C 5-C 5+B']],
      ['236[A] > ]A[ > 236A > B > C', ['2 3 6+A 5-A 2 3 6+A 5-A 5+B 5+C']],
      ['[A] > 236B > ]A[ > C', ['5+A 5-A 5+A 2 3 6+B 5-B 5-A 5+C']],
      ['6 > ]A[ > A > B > C', ['5+A 6 5-A 5+A 5-A 5+B 5+C']],
      ['[A+C] > D > ]A+C[ > [B+D] > 236A+C > ]B+D[ > C', [
        '5+A+C 5 5+D 5-D 5-A-C 5+B+D 2 3 6+A+C 5-A-C 5 5-B-D 5+C',
        '5+A+C 5 5+D 5-D 5-A-C 5+B+D 2 3 6+A+C 5 5-B-D 5-A-C 5+C',
      ]],
    ]
    for (const [move, inputs] of accepted) {
      for (const frames of inputs) expect(run(move, frames), `${String(move)}: ${frames}`).toMatchObject({ success: true })
    }
  })

  it('accepts a stage that releases and presses in either order', () => {
    const run = (move: Notation, frames: string) => createExercise(move, { buttons: ['A', 'B', 'C', 'D'] }).run(`${frames} 5*4`)
    const marco = '[A+C] > D > ]A+C[+[B+D] > 236A+C > ]B+D[ > C'
    for (const swap of ['5-A-C+B+D', '5-A-C 5+B+D', '5+B+D 5-A-C', '5+B 5-A-C+D']) {
      expect(run(marco, `5+A+C 5 5+D 5-D ${swap} 2 3 6+A+C 5-A-C 5 5-B-D 5+C`), swap).toMatchObject({ success: true })
    }
    for (const swap of ['5-A+B', '5-A 5+B', '5+B 5-A']) {
      for (const [move, followUp] of [['[A] > ]A[+B', ''], ['[A] > ]A[+B > C', '5-B 5+C'], ['[A] > ]A[+B > B > C', '5-B 5+B 5-B 5+C']] as const) {
        expect(run(move, `5+A 5*3 ${swap} ${followUp}`), `${move}: ${swap}`).toMatchObject({ success: true })
      }
    }
    for (const press of ['5+A+B', '5+A 5+B', '5+B 5+A']) {
      expect(run(['[A]+B', { holdDurations: 8 }], `${press} 5*8 5-A-B`), press).toMatchObject({ success: true })
      expect(run('[A]+B > ]A[ > C', `${press} 5*3 5-A 5+C`), press).toMatchObject({ success: true })
    }
    expect(run('[A]+B > ]A[ > A+B > C', '5+A+B 5-B 5-A 5+A+B 5-A-B 5+C')).toMatchObject({ success: true })
    expect(run('[C] > A+]C[ > C > A > B', '5+C 5*3 5-C+A 5-A 5+C 5-C+A 5-A 5+B')).toMatchObject({ success: true })
    expect(run('[C] > A+]C[ > C > A+D > B', '5+C 5*3 5-C+A 5-A 5+C 5-C+A 5+D 5-A-D 5+B')).toMatchObject({ success: true })
    expect(run('[A] > ]A[+B > C', '5+A 5*3 5+B 5*5')).toMatchObject({ reason: 'wrong-move', command: { commandId: 'B' } })
    expect(run('[A] > ]A[+B > C', '5+A 5*3 5-A 5+C')).toMatchObject({ reason: 'wrong-move', command: { commandId: 'C' } })
  })

  it('still ends on a wrong press after a stage that holds or releases the button', () => {
    const run = (move: Notation, frames: string) => createExercise(move, { buttons: ['A', 'B', 'C'] }).run(`${frames} 5*3`)
    expect(run('[A] > ]A[ > 236A > B', '5+A 5*3 5-A 5+A')).toMatchObject({ reason: 'wrong-move', tick: 6 })
    expect(run('[A] > ]A[ > 236A > B', '5+A 5*3 5-A 5+C')).toMatchObject({ reason: 'wrong-move', command: { commandId: 'C' } })
    expect(run('[A] > ]A[ > A > B > C', '5+A 5*3 5-A 5+A 5-A 5+C')).toMatchObject({ reason: 'wrong-move', command: { commandId: 'C' } })
    expect(run('[A] > ]A[ > A > B > C', '5+A 5*3 5-A 5+A 5-A 5+A')).toMatchObject({ reason: 'wrong-move', tick: 8 })
  })

  it('tells a tap from the hold of the same button that follows it', () => {
    const run = (move: Notation, frames: string) => createExercise(move, { buttons: ['LP', 'MP'] }).run(`${frames} 5*3`)
    expect(run(['LP > [LP] > MP', { holdDurations: 4 }], '5+LP 5*4 5-LP 5*6 5+LP 5*8 5-LP 5*6 5+MP')).toMatchObject({ success: true })
    expect(run('LP > [LP] > MP', '5+LP 5-LP 5+LP 5-LP 5+MP')).toMatchObject({ success: true })
    expect(run('[LP] > ]LP[ > [LP] > MP', '5+LP 5*3 5-LP 5+LP 5*3 5-LP 5+MP')).toMatchObject({ success: true })
    expect(run('LP > [LP] > MP', '5+LP 5-LP 5+MP')).toMatchObject({ reason: 'wrong-move', command: { commandId: 'MP' } })
  })

  it('lets the press of a hold with directions come out', () => {
    const run = (move: Notation, frames: string, buttons = ['A', 'B', 'P', 'K']) => createExercise(move, { buttons }).run(`${frames} 5*3`)
    const repeated: Notation = ['236P > 236[P]', { holdDurations: 10 }]
    expect(run(repeated, '2 3 6+P 5*4 5-P 5*6 2 3 6+P 6*12 6-P')).toMatchObject({ success: true })
    expect(run('22A > 22[A]', '2 5 2+A 5-A 2 5 2+A 2 2-A')).toMatchObject({ success: true })
    expect(run('A > 6A > 6[A]', '5+A 5-A 6+A 5-A 6+A 6 6-A')).toMatchObject({ success: true })
    expect(run('2A > B > 22[A]', '2+A 5-A 5+B 5-B 2 5 2+A 2 2-A')).toMatchObject({ success: true })
    expect(run('236[P]', '2 3 6+P 6 6-P', ['P', '236P'])).toMatchObject({ success: true })
    expect(run(repeated, '2 3 6+P 5*4 5-P 5*6 2 3 6+K')).toMatchObject({ reason: 'wrong-move' })
  })

  it('follows the priority the game gives its specials', () => {
    const commands = [{ ...moveInputToCommand('623P'), priority: 1 }]
    expect(createExercise('P > 623P', { commands }).run('5+P 5-P 6 2 3+P 5*3')).toMatchObject({ success: true })
    expect(createExercise('P > P', { commands }).run('5+P 5-P 6 2 3+P 5*3')).toMatchObject({ reason: 'wrong-move', command: { commandId: '623P' } })
  })

  it('still ends on a wrong press when only directions are left', () => {
    expect(createExercise('[P] > 66').run('5+P 5*3 5-P 6 5 6 5*3')).toMatchObject({ success: true })
    for (const move of ['[P] > 66', '[P] > 6']) {
      expect(createExercise(move).run('5+P 5*3 5-P 5+P 5*3'), move).toMatchObject({ reason: 'wrong-move', tick: 6 })
    }
  })

  it('lets a motion the game knows on its own come out on the way', () => {
    const run = (move: string, frames: string) => createExercise(move, { buttons: ['P', '236', '66'] }).run(`${frames} 5*3`)
    expect(run('236 > P', '2 3 6 5+P')).toMatchObject({ success: true })
    expect(run('236P', '2 3 6 6+P')).toMatchObject({ success: true })
    expect(run('66 > P', '6 5 6 5+P')).toMatchObject({ success: true })
    expect(run('P > 236 > P', '5+P 5-P 2 3 6 5+P')).toMatchObject({ success: true })
    expect(run('236 > P', '6 5 6')).toMatchObject({ reason: 'wrong-move', command: { commandId: '66' } })
    expect(run('P > 236', '2 3 6')).toMatchObject({ reason: 'wrong-move', command: { commandId: '236' } })
  })

  it('accepts a chord until a second move has come out', () => {
    const buttons = ['A', 'B', 'C']
    expect(createExercise('A+B+C', { buttons }).run('5+A 5+B+C 5*3')).toMatchObject({ success: true, tick: 2 })
    expect(createExercise('A+B+C', { buttons }).run('5+A 5+B 5+C 5*3')).toMatchObject({ reason: 'wrong-move' })
    const chord = { ...moveInputToCommand('A+B'), priority: 5 }
    for (const move of ['B+A', 'B+A > C']) {
      expect(createExercise(move, { buttons, commands: [chord] }).run('5+A+B 5-A-B 5+C 5*3'), move).toMatchObject({ success: true })
    }
  })

  it('does not grade a hold that was dropped and picked up again', () => {
    const run = (frames: string) => createExercise('[P] > 236K > ]P[').run(frames)
    expect(run('5+P 5*3 2 3 6+K 5-K 5*3 5-P 5*2')).toMatchObject({ success: true, report: { grade: 'perfect' } })
    const dropped = run('5+P 5*3 2 3-P 6+K 5-K 5*2 5+P 5*3 5-P 5*300')
    expect(dropped).toMatchObject({ success: false, report: { completed: false, analysis: { missed: [{ check: 'held-buttons', actual: 5, allowed: 7 }] } } })
    expect(dropped?.report?.grade).toBeUndefined()
  })

  it('waits for a move that may still be replaced', () => {
    const buttons = ['LP', 'LK']
    expect(createExercise('LP+LK', { buttons }).run('5+LP 5+LK 5*2')).toMatchObject({ success: true, tick: 2 })
    expect(createExercise('LP+LK', { buttons }).run('5+LP 5*2')).toMatchObject({ reason: 'wrong-move', tick: 1 })
    expect(createExercise('236P').run('2 3+P 6 5*2')).toMatchObject({ reason: ATTEMPT_END_REASON.WRONG_MOVE, tick: 2 })
  })

  it('leaves time to try again after an unfinished input', () => {
    expect(createExercise('236P').run('2 3 6 5*60 4*60 2 3 6+P 5*2')).toMatchObject({ success: true, tick: 126, report: { grade: 'good', durationFrames: 3 } })
    expect(createExercise('236P', { timeoutFrames: 20 }).run('2 3 6 5*16')).toBeUndefined()
    expect(createExercise('236P', { timeoutFrames: 20 }).run('2 3 6 5*17')).toMatchObject({ reason: 'timeout-incomplete', tick: 20 })
    expect(createExercise('236P').run('2*2 3*12 6+P 5*3')).toMatchObject({
      reason: 'wrong-move', command: { commandId: 'P' }, report: { analysis: { missed: [{ check: 'direction-step-gap', actual: 12 }] } },
    })
  })

  it('lowers the grade for every earlier try, but not for rolling into the motion', () => {
    const getReport = (inputs: string) => createExercise('236P').run(`${inputs} 5*2`)?.report
    expect(getReport('2 3 6+P')).toMatchObject({ grade: 'perfect', score: 100 })
    expect(getReport('2 3 5*20 2 3 6+P')).toMatchObject({ grade: INPUT_GRADE.GOOD, score: 80 })
    expect(getReport('2 3 5*20 2 3 6 5*20 2 3 6+P')).toMatchObject({ grade: INPUT_GRADE.FAIR, score: 60 })
    for (const inputs of ['4 1 2 3 6+P', '2 3 2 3 6+P', '2*10 5*20 2 3 6+P']) expect(getReport(inputs), inputs).toMatchObject({ grade: 'perfect', score: 100 })
  })

  it('counts the failed tries before the move', () => {
    const run = (inputs: string) => createExercise('236P').run(`${inputs} 5*2`)
    expect(run('2 3 5*20 2 3 6+P')).toMatchObject({ success: true, report: { completed: true, failedTries: 1 } })
    for (const inputs of ['2 3 6+P', '4 1 2 3 6+P', '2*10 5*20 2 3 6*3 6+P']) expect(run(inputs), inputs).toMatchObject({ success: true, report: { failedTries: 0 } })
  })

  it('counts a double tap that needed a second try', () => {
    const run = (inputs: string) => createExercise(['66', { motions: { 66: { doubleTapFrames: 8 } } }], { buttons: [] }).run(`${inputs} 5*2`)
    for (const inputs of ['6*2 5*16 6 5 6', '6 2 6 5*30 6 5 6', '6 5*16 6 5*20 6 5 6']) {
      expect(run(inputs), inputs).toMatchObject({ success: true, report: { failedTries: 1 } })
    }
    for (const inputs of ['6 5 6', '6 5*60 6 5 6', '6*40 5*3 6 5 6', '6*40 3*2 6*3 5*20 6 5 6']) {
      expect(run(inputs), inputs).toMatchObject({ success: true, report: { failedTries: 0 } })
    }
  })

  it('remembers every try of a long attempt', () => {
    const create = (move: Notation = '236P') => createExercise(move, { timeoutFrames: 3600 })
    expect(create().run('2 3 5*20 2 3 5*900 2 3 5*900 2 3 6+P 5*2')).toMatchObject({ success: true, report: { failedTries: 3 } })

    const waiting = create(['236P', { motions: { 236: { lateButtonFrames: 8 } } }])
    waiting.run('2 3 5*30 6 5*900')
    expect(waiting.getState().report?.analysis.missed).toMatchObject([{ check: 'direction-step-gap', actual: 31 }])

    expect(create('K > 236P').run('5+K 5-K 5*900 2 3 6+P 5*2')).toMatchObject({ success: true, report: { completed: true } })
  })

  it('starts the timeout over after each correct move', () => {
    const create = () => createExercise(['236K > K > P', { stageGaps: { max: 40 } }], { timeoutFrames: 30 })
    expect(create().run('5*20 2 3 6+K 5-K 5*27 5+K 5-K 5*27 5+P 5*2')).toMatchObject({ success: true })
    expect(create().run('5*20 2 3 6+K 5-K 5*28')).toBeUndefined()
    expect(create().run('5*20 2 3 6+K 5-K 5*29')).toMatchObject({ reason: 'timeout-incomplete', tick: 53 })
  })

  it('ends when no input arrives', () => {
    const exercise = createExercise('236P', { timeoutFrames: 10 })
    expect(exercise.run('5*9')).toBeUndefined()
    expect(exercise.run('5')).toMatchObject({ reason: 'timeout-no-input', frames: 0 })
  })

  it('counts a move on the last frame and rejects an impossible timeout', () => {
    expect(createExercise('236P', { timeoutFrames: 3 }).run('2 3 6+P 5*2')).toMatchObject({ success: true })
    expect(createExercise('236P', { timeoutFrames: 3 }).run('5*2 5+K 5*3')).toMatchObject({ reason: 'wrong-move' })
    expect(createExercise('236P', { timeoutFrames: 3 }).run('2*2 3 6+P')).toMatchObject({ reason: 'timeout-incomplete' })

    const rotation: Notation = ['6248P', { rotation: { rotations: 2 } }]
    const shortest: [Notation, number][] = [['236P', 3], [['[4]6P', { chargeDurations: 45 }], 46], [rotation, 6], ['236P > 66', 4]]
    for (const [move, frames] of shortest) {
      expect(() => createExercise(move, { timeoutFrames: frames }), String(move)).not.toThrow()
      expect(() => createExercise(move, { timeoutFrames: frames - 1 }), String(move)).toThrow(`needs at least ${frames}`)
    }
  })

  it('validates and resets the timeout for each move in a chain', () => {
    const move: Notation = ['P > K > P', { stageGaps: [{}, { min: 20 }, { min: 20 }] }]
    expect(createExercise(move, { timeoutFrames: 30 }).run('5+P 5-P*19 5+K 5-K*19 5+P 5*2')).toMatchObject({ success: true })
    expect(() => createExercise(move, { timeoutFrames: 19 })).toThrow('needs at least 20')
  })

  it('measures the motion, not what came before it', () => {
    expect(createExercise('623P').run('6*30 2 3+P 5*2')).toMatchObject({
      success: true,
      frames: 32,
      report: { grade: 'perfect', durationFrames: 3, stages: [{ firstHold: { step: 'forward', frames: 30 } }] },
    })
  })
})

describe('the goal', () => {
  it('drills a range of stages', () => {
    const move: Notation = ['236K > 6K > P', { stageGaps: { min: 8, max: 20 } }]
    const exercise = createExercise(move, { stages: { from: 1, to: 2 } })
    expect(exercise.run('6+K 5-K 5*6 5+P 5*2')).toMatchObject({ success: true, command: { commandId: '236K > 6K > P#2-3' } })
    expect(() => createExercise(move, { stages: { from: 1, to: 3 } })).toThrow('has no stages 1 to 3')
  })

  it('requires the input to be entered as asked', () => {
    const walk: Notation = ['6 > 236P', { stageGaps: [undefined, { min: 1 }] }]
    const goal = { input: walk }
    expect(createExercise('236P', goal).run('6*10 5*10 2 3 6+P 5*2')).toMatchObject({ success: true })
    expect(createExercise('236P', goal).run('2 3 6+P 5*2')).toMatchObject({ success: false, reason: 'input-not-completed' })
  })

  it('compares with a stricter form than the game accepts', () => {
    const dp: Notation = ['623P', { alternatives: ['323'] }]
    expect(createExercise(dp).run('3 2 3+P 5*2')).toMatchObject({ success: true })
    expect(createExercise(dp, { input: '623P' }).run('3 2 3+P 5*2')).toMatchObject({ reason: 'input-not-completed' })
  })

  it('can require exactly the written directions', () => {
    const charge: Notation = ['[2]8K', { chargeDurations: 10 }]
    const exact = { input: ['[2]8K', { chargeDurations: 10, exact: true }] as Notation }
    for (const frames of ['1*10 8+K 5*2', '3*4 2*4 1*4 8+K 5*2']) {
      expect(createExercise(charge).run(frames), frames).toMatchObject({ success: true })
      expect(createExercise(charge, exact).run(frames), frames).toMatchObject({ reason: 'input-not-completed', command: { commandId: '[2]8K' } })
    }
    expect(createExercise(charge, exact).run('1*4 2*10 8+K 5*2')).toMatchObject({ success: true, report: { grade: 'perfect' } })
    const dp: Notation = ['623P', { alternatives: ['323'], exact: true }]
    expect(createExercise(['623P', { alternatives: ['323'] }], { input: dp }).run('3 2 3+P 5*2')).toMatchObject({ reason: 'input-not-completed' })
    const fireballWithShortcut: Notation = ['236P', { alternatives: ['26'] }]
    const exactFireball: Notation = ['236P', { exact: true }]
    expect(createExercise(fireballWithShortcut, { input: exactFireball }).run('2 6+P 5*2')).toMatchObject({ reason: ATTEMPT_END_REASON.INPUT_NOT_COMPLETED })
  })

  it('requires a score', () => {
    expect(createExercise('236P', { minScore: 90 }).run('2 3 6 6+P 5*2')).toMatchObject({ success: true, report: { grade: INPUT_GRADE.NEAR_PERFECT } })
    expect(createExercise('236P', { minScore: 100 }).run('2 3 6 6+P 5*2')).toMatchObject({ reason: ATTEMPT_END_REASON.SCORE_TOO_LOW })
    const retry = '2 3 5*20 2 3 6+P 5*2'
    expect(createExercise('236P', { minScore: 80 }).run(retry)).toMatchObject({ success: true, report: { score: 80 } })
    expect(createExercise('236P', { minScore: 81 }).run(retry)).toMatchObject({ success: false, reason: ATTEMPT_END_REASON.SCORE_TOO_LOW, report: { score: 80 } })
    for (const minScore of [-1, 101, 80.5]) expect(() => createExercise('236P', { minScore }), String(minScore)).toThrow('minimum score from 0 to 100')
  })

  it('keeps the time a move has to be pressed at', () => {
    const timed: Notation = ['P', { id: 'cue', stageGaps: [{ min: 30, max: 32 }] }]
    expect(createExercise(timed).run('5*30 5+P 5*3')).toMatchObject({ success: true, report: { grade: 'perfect', stages: [{ gapFromPrevious: 30, gapMarginFrames: 2 }] } })
    expect(createExercise(timed).run('5*3 5+P 5*3')).toMatchObject({ reason: 'wrong-move', report: { completed: false } })
    expect(createExercise(timed, { earlyInputs: EARLY_INPUTS.FAIL }).run('5*3 5+P 5*3')).toMatchObject({ reason: 'early-input', tick: 4 })
    expect(createExercise(['P > K', { stageGaps: [{ min: 5 }] }]).run('5+P 5-P 5+K 5*3')).toMatchObject({ success: false })
  })

  it('rejects a move that differs from the game move with the same id', () => {
    expect(() => createExercise(['2K', { id: 'P' }])).toThrow('differs from the game')
  })
})

describe('closing an attempt', () => {
  const CLOSING_FRAMES = { quiet: 4, max: 10 }

  it('grades it once, when no new input came for a while', () => {
    const exercise = createExercise('236P', { minScore: 90, closingFrames: CLOSING_FRAMES })
    expect(exercise.run('2 3 6+P 6*2 5+K 5*3')).toBeUndefined()
    expect(exercise.getState().phase).toBe(INPUT_EXERCISE_PHASE.CLOSING)
    expect(exercise.getProgress()).toMatchObject({ attempts: 0, successes: 0 })
    expect(exercise.run('5')).toMatchObject({ success: false, reason: ATTEMPT_END_REASON.SCORE_TOO_LOW, tick: 3, report: { score: 80, extraButtons: [{ button: 'K' }] } })
    expect(exercise.getProgress()).toMatchObject({ status: 'failure', attempts: 1, successes: 0, streak: 0 })
    const ended = exercise.getState()
    expect(ended.report).toBe(ended.results[0]?.report)
    exercise.run('5-K 5+K')
    expect(exercise.getState().results).toEqual(ended.results)
  })

  it('does not wait for a button to be let go', () => {
    const exercise = createExercise('236P', { closingFrames: CLOSING_FRAMES })
    expect(exercise.run('2 3 6+P 6*3')).toBeUndefined()
    expect(exercise.run('6')).toMatchObject({ success: true, report: { score: 100 } })
  })

  it('stops waiting at the limit', () => {
    const exercise = createExercise('236P', { closingFrames: CLOSING_FRAMES })
    expect(exercise.run('2 3 6+P 5+K 5-K 5 5+K 5-K 5 5+K 5-K 5')).toBeUndefined()
    expect(exercise.run('5+K')).toMatchObject({ success: true, report: { extraButtons: [{ tick: 4 }, { tick: 7 }, { tick: 10 }, { tick: 13 }] } })
  })

  it('subtracts closing frames from the pause after the outcome', () => {
    const exercise = createExercise('236P', { reps: 2, closingFrames: CLOSING_FRAMES })
    exercise.run('2 3 6+P 5*2')
    expect(exercise.getState().phase).toBe(INPUT_EXERCISE_PHASE.CLOSING)
    const closingStartedAt = exercise.state.tick
    exercise.run('5*2')
    expect(exercise.getProgress().resetAtTick).toBe(closingStartedAt + OUTCOME_RESET_FRAMES)
  })

  it('waits after another move too, and longer while a needed hold lasts', () => {
    const wrong = createExercise('236P', { closingFrames: CLOSING_FRAMES })
    expect(wrong.run('5+K 5*3')).toBeUndefined()
    expect(wrong.run('5')).toMatchObject({ reason: ATTEMPT_END_REASON.WRONG_MOVE, tick: 1 })
    const held = createExercise(['236[P]', { holdDurations: 30 }], { commands: [{ ...moveInputToCommand('236P'), priority: 1 }], closingFrames: CLOSING_FRAMES })
    expect(held.run('2 6+P 6*4')).toBeUndefined()
  })

  it('ends at once when the time runs out', () => {
    expect(createExercise('236P', { timeoutFrames: 10, closingFrames: CLOSING_FRAMES }).run('2 3 5*8')).toMatchObject({ reason: ATTEMPT_END_REASON.INCOMPLETE, tick: 10 })
  })
})

describe('early inputs', () => {
  const FOLLOW_UP: Notation = ['236K > K', { stageGaps: { min: 6, max: 12 } }]
  const CLEAN = '2 3 6+K 5-K 5*4 5+K 5*2'
  const ONE_EARLY = '2 3 6+K 5-K 5+K 5-K 5*2 5+K 5*2'
  const TWO_EARLY = '2 3 6+K 5-K 5+K 5-K 5+K 5-K 5+K 5*2'

  it('lower the grade with every press', () => {
    const [clean, one, two] = [CLEAN, ONE_EARLY, TWO_EARLY].map((frames) => createExercise(FOLLOW_UP).run(frames))
    expect(clean).toMatchObject({ success: true, report: { grade: 'perfect', score: 100 } })
    expect(one).toMatchObject({ success: true, report: { grade: 'good', analysis: { earlyInputs: [{ framesEarly: 4 }] } } })
    expect(two).toMatchObject({ success: true, report: { grade: 'fair' } })
    expect(two!.report!.score).toBeLessThan(one!.report!.score!)
  })

  it('count a chord once', () => {
    const run = (move: string, early: string, late: string) => createExercise([move, { stageGaps: { min: 6, max: 12 } }], { buttons: ['MP', 'LK', 'MK'] })
      .run(`5+MP 5-MP 5+${early} 5-${early.replace('+', '-')} 5*2 5+${late} 5*3`)?.report
    const chord = run('MP > LK+MK', 'LK+MK', 'LK+MK')
    expect(chord).toMatchObject({ grade: 'good', extraButtons: [] })
    expect(chord?.score).toBe(run('MP > LK', 'LK', 'LK')?.score)
  })

  it('fail a drill that asks for a clean input', () => {
    for (const frames of [ONE_EARLY, TWO_EARLY]) {
      expect(createExercise(FOLLOW_UP, { minScore: 90 }).run(frames)).toMatchObject({ reason: ATTEMPT_END_REASON.SCORE_TOO_LOW })
    }
  })

  it('can end the attempt at once with the same analysis', () => {
    const allowed = createExercise(FOLLOW_UP)
    const failing = createExercise(FOLLOW_UP, { earlyInputs: EARLY_INPUTS.FAIL })
    allowed.run('2 3 6+K 5-K')
    expect(failing.run('2 3 6+K 5-K')).toBeUndefined()
    const result = failing.run('5+K')
    expect(result).toMatchObject({ reason: 'early-input', tick: 5, report: { analysis: { earlyInputs: [{ framesEarly: 4 }] } } })
    expect(allowed.run('5+K 5-K 5*2 5+K 5*2')?.report?.analysis.earlyInputs).toEqual(result?.report?.analysis.earlyInputs)
  })
})

describe('grading', () => {
  it('compares every part with the ideal', () => {
    const grade = (frames: string, move: Notation = '236P', options: ExerciseOptions = {}) => createExercise(move, options).run(`${frames} 5*3`)?.report?.grade
    expect(grade('2 3 6+P')).toBe('perfect')
    expect(grade('2 3*2 6+P')).toBe('near-perfect')
    expect(grade('2 3 6 6+P')).toBe('near-perfect')
    expect(grade('2 3*4 6+P')).toBe('good')
    expect(grade('2 3*6 6+P')).toBe('fair')
    expect(grade('6*10 6+K', '6K')).toBe('perfect')
    expect(grade('5+LP 5+LK', 'LP+LK', { buttons: ['LP', 'LK'] })).toBe('near-perfect')
    expect(createExercise('LP+LK', { buttons: ['LP', 'LK'] }).run('5+LP 5+LK 5*2')?.report?.stages[0]?.parts)
      .toMatchObject([{ part: INPUT_PART.CHORD, inputs: ['LP', 'LK'], offsetFrames: 1 }])
    expect(grade('4*42 6+P', ['[4]6P', { chargeDurations: 40 }])).toBe(INPUT_GRADE.PERFECT)
    expect(grade('4*90 6*3 6+P', ['[4]6P', { chargeDurations: 40 }])).toBe(INPUT_GRADE.GOOD)
  })

  it('grades the pace of a person, however long the motion is', () => {
    const reader = { lateButtonFrames: 9, directionStepGapFrames: 11 }
    for (const steps of ['236', '41236', '236236']) {
      const hold = (frames: number) => {
        const directions = [...steps].map((step) => `${step}*${frames}`).join(' ')
        return createExercise(`${steps}P`, { reader }).run(`${directions} ${steps.at(-1)}+P 5*3`)?.report
      }
      expect(hold(1), steps).toMatchObject({ grade: INPUT_GRADE.NEAR_PERFECT })
      expect(hold(3), steps).toMatchObject({ grade: INPUT_GRADE.GOOD })
      expect(hold(4), steps).toMatchObject({ grade: INPUT_GRADE.GOOD })
      expect(hold(7), steps).toMatchObject({ grade: INPUT_GRADE.FAIR })
      expect(hold(8), steps).toMatchObject({ grade: INPUT_GRADE.SLOPPY })
      expect(hold(3)!.score, steps).toBeGreaterThanOrEqual(70)
    }
  })

  it('ignores a spare button of an accepted chord', () => {
    const twoPunches: Notation = ['236PP', { buttonAliases: { P: ['LP', 'MP', 'HP'] } }]
    const run = (frames: string) => createExercise(twoPunches, { buttons: ['LP', 'MP', 'HP', 'LK'], reader: { simultaneousButtonWindow: 1 } }).run(`${frames} 5*3`)?.report
    expect(run('2 3 6+LP+MP+HP')).toMatchObject({ grade: INPUT_GRADE.PERFECT, extraButtons: [] })
    expect(run('2 3 6+LP+MP+LK')).toMatchObject({ grade: INPUT_GRADE.GOOD, extraButtons: [{ button: 'LK', tick: 3 }] })
  })

  it('compares only with what a player can reach', () => {
    const run = (move: Notation, frames: string, options: ExerciseOptions = {}) => createExercise(move, options).run(`${frames} 5*3`)
    const perfect = { success: true, report: { grade: 'perfect', score: 100 } }
    for (const [move, frames] of [['22P', '2 5 2+P'], ['66P', '6 5 6+P'], ['662P', '6 5 6 2+P'], ['66', '6 5 6'], ['66', '6*6 5 6']] as const) {
      expect(run(move, frames, { minScore: 100 }), move).toMatchObject(perfect)
    }
    expect(run('22P', '2 5 2+P')?.report?.stages[0]?.strayDirections).toEqual([])
    expect(run('22P', '2 5*2 2+P')?.report).toMatchObject({ grade: 'near-perfect', stages: [{ strayDirections: [{ step: 'neutral', tick: 3, frames: 1 }] }] })
    expect(run(['22P', { regions: { 2: 'down' } }], '1 5 2+P')).toMatchObject(perfect)
    expect(run('66', '6 5*4 6')?.report).toMatchObject({ grade: INPUT_GRADE.GOOD, score: 76 })
    expect(run('66', '6*5 5*8 6')?.report).toMatchObject({ grade: 'fair' })

    const chain: Notation = ['236P > 236K', { stageGaps: { min: 1, max: 10 } }]
    expect(run(chain, '2 3 6+P 2-P 3 6+K')).toMatchObject(perfect)
    expect(run(chain, '2 3 6+P 5-P 2 3 6+K')).toMatchObject({ report: { grade: 'near-perfect' } })
  })

  it('forgives a long first direction', () => {
    expect(createExercise('236P').run('2*8 3 6+P 5*2')?.report).toMatchObject({
      grade: 'perfect',
      stages: [{ firstHold: { step: 'down', frames: 8 }, motionFrames: 3 }],
    })
    expect(createExercise('236P').run('2 3*8 6+P 5*2')?.report).toMatchObject({ grade: 'fair', stages: [{ motionFrames: 10 }] })
  })

  it('reports strays, extra buttons, gaps, and the lead-in', () => {
    const report = createExercise(['236P > K', { stageGaps: { max: 10 } }], { buttons: ['P', 'K'] }).run('4*2 2 3 5 6+P 5-P 5+K 5*2')?.report
    expect(report).toMatchObject({
      leadInFrames: 2,
      stages: [{ strayDirections: [{ step: 'neutral', tick: 5, frames: 1 }] }, { gapFromPrevious: 2, gapMarginFrames: 8 }],
    })
    expect(createExercise('236P', { buttons: ['P'] }).run('2 3+LK 6+P 5*2')?.report?.extraButtons).toEqual([{ button: 'LK', tick: 2 }])
    expect(createExercise('236]P[').run('5+P 2 3 6-P 5*2')?.report).toMatchObject({ grade: 'perfect', extraButtons: [] })
    expect(createExercise('236]P[').run('5+P 5-P 5+P 2 3 6-P 5*2')?.report).not.toMatchObject({ extraButtons: [] })
  })

  it('counts a direction that stays held from where it completed its stage', () => {
    const walk = createExercise('6 > 236P').run('6*10 5*3 2 3 6+P 5*3')
    expect(walk?.report?.stages[0]?.motionFrames).toBe(1)
    expect(createExercise('66').run('6*6 5 6 5*3')?.report?.stages[0]?.motionFrames).toBe(1)
  })

  it('measures a failed attempt without grading it', () => {
    const { report } = createExercise(['[4]6P', { chargeDurations: 45 }]).run('4*38 6+P 5*3')!
    expect(report).toMatchObject({ completed: false, analysis: { missed: [{ check: 'hold-durations', actual: 38, allowed: 45 }] } })
    expect(report).not.toHaveProperty('grade')
    expect(createExercise('236P').run('2 3 5*300')?.report?.stages[0]?.parts).toMatchObject([{ inputs: [DIRECTION_STEP.DOWN, DIRECTION_STEP.DOWN_FORWARD], offsetFrames: 0 }])
    const late = createExercise(['236P > K', { stageGaps: { max: 6 } }]).run('4*5 2 3 6+P 5-P 5*300')?.report
    expect(late).toMatchObject({ completed: false, leadInFrames: 5, stages: [{ completed: true }] })
  })

  it('takes the inputs and the timing of a failed attempt from the same try', () => {
    const input: Notation = ['6 > 236P', { stageGaps: { min: 1, max: 6 } }]
    const report = createExercise('236P', { input }).run('6 5*4 6 5*8 2 3 6+P 5*3')?.report
    const [first] = report?.analysis.matched ?? []
    expect(report?.completed).toBe(false)
    expect(first).toMatchObject({ stage: 0, tick: report?.analysis.stageTimings[0]?.startTick })
    expect(report?.stages[0]?.motionFrames).toBe(1)
  })

  it('records the grade driver', () => {
    expect(createExercise('236P').run('2 3 6+P 5*3')?.report?.gradeDriver).toBeUndefined()
    expect(createExercise('236P').run('2 3*2 6+P 5*3')?.report).toMatchObject({
      grade: INPUT_GRADE.NEAR_PERFECT,
      gradeDriver: { kind: GRADE_DRIVER.PART, stage: 0, part: { part: INPUT_PART.DIRECTION, inputs: [DIRECTION_STEP.DOWN_FORWARD, DIRECTION_STEP.FORWARD], offsetFrames: 1 } },
    })
    expect(createExercise('236P').run('2 3*6 6+P 5*3')?.report).toMatchObject({
      grade: INPUT_GRADE.FAIR,
      gradeDriver: { kind: GRADE_DRIVER.PART, stage: 0, part: { part: INPUT_PART.DIRECTION, inputs: [DIRECTION_STEP.DOWN_FORWARD, DIRECTION_STEP.FORWARD], offsetFrames: 5 } },
    })
    expect(createExercise(['MP > K', { stageGaps: { min: 10, max: 20 } }], { buttons: ['MP', 'K'] }).run('5+MP 5-MP 5*6 5+K 5-K 5*2 5+K 5*3')?.report).toMatchObject({
      grade: INPUT_GRADE.GOOD,
      gradeDriver: { kind: GRADE_DRIVER.EARLY_INPUT },
    })
    expect(createExercise('236P').run('2 3 5*20 2 3 6+P 5*3')?.report).toMatchObject({
      grade: INPUT_GRADE.GOOD,
      gradeDriver: { kind: GRADE_DRIVER.RETRY },
      failedTries: 1,
    })
    expect(createExercise('236P', { buttons: ['P'] }).run('2 3+LK 6+P 5*3')?.report).toMatchObject({
      grade: INPUT_GRADE.GOOD,
      gradeDriver: { kind: GRADE_DRIVER.EXTRA_BUTTON },
      extraButtons: [{ button: 'LK', tick: 2 }],
    })
    expect(createExercise('236P', { buttons: ['P'] }).run('2 3+LK 3*4 6+P 5*3')?.report, 'the larger loss of the same grade').toMatchObject({
      grade: INPUT_GRADE.GOOD,
      score: 70,
      gradeDriver: { kind: GRADE_DRIVER.PART },
      extraButtons: [{ button: 'LK' }],
    })
  })

  it('does not call the button of an earlier try an extra press', () => {
    const held = createExercise(['236[P]', { holdDurations: 10 }], { buttons: ['P'] }).run('2 3 6+P 6*3 6-P 5*20 2 3 6+P 6*9 6-P 5*3')
    expect(held).toMatchObject({ success: true, report: { score: 80, failedTries: 1, extraButtons: [] } })
  })
})

describe('a full exercise', () => {
  const REP = '2 3 6+P 5-P'

  it('runs ten reps and summarizes them', () => {
    const exercise = createExercise('236P', { reps: 10, countdownFrames: 3 })
    const phases = new Set<string>()
    for (let rep = 0; rep < 10; rep += 1) {
      for (const frames of ['5*3', '5', REP, '5']) {
        exercise.run(frames)
        phases.add(exercise.getState().phase)
      }
      if (rep < 9) exercise.run('5*4')
    }
    expect([...phases]).toEqual(['countdown', 'listening', 'reading', 'feedback', 'complete'])
    expect(exercise.getProgress()).toMatchObject({ attempts: 10, successes: 10, streak: 10, finished: true })
    expect(exercise.getProgress().resetAtTick).toBeUndefined()
    expect(summarizeExerciseAttempts(exercise.getState().results.map((result) => ({ ...result, score: result.report!.score! })))).toEqual({
      attempts: 10,
      successes: 10,
      bestStreak: 10,
      grades: { perfect: 10, 'near-perfect': 0, good: 0, fair: 0, sloppy: 0 },
      score: 100,
      averageHit: 100,
      averageMiss: undefined,
      averageFrames: 3,
      fastestFrames: 3,
    })
    expect(createExercise('236P').getState().phase).toBe(INPUT_EXERCISE_PHASE.LISTENING)
    exercise.run('5*50')
    expect(exercise.getProgress().attempts).toBe(10)
    expect(exercise.state.players[0]?.inputHistory.length).toBeGreaterThan(100)
  })

  it('ignores input during the pause', () => {
    const exercise = createExercise('236P', { countdownFrames: 5 })
    exercise.run('5*5 2 3 6+P 5-P 5')
    const [first] = exercise.getState().results
    const moveCount = getMoves(exercise.events).length
    exercise.run('5+K 5-K 2 3')
    expect(exercise.getState().results).toEqual([first])
    // The motion straddles the countdown boundary at tick 20.
    exercise.run('5*3 2 3')
    expect(exercise.state.tick).toBe(19)
    expect(exercise.getState().phase).toBe(INPUT_EXERCISE_PHASE.COUNTDOWN)
    expect(getMoves(exercise.events)).toHaveLength(moveCount)
    expect(exercise.run('6+P 5*2')).toMatchObject({ reason: 'wrong-move', command: { commandId: 'P', tick: 20 } })
  })

  it('ignores a button held since before the window until it is pressed again', () => {
    for (const frames of ['5+P*2 5*30', '5+P*2 5-P', '5+P*2 5*3 5-P 5*3', '5+K*2 5*3 5-K 5*3']) {
      const held = createExercise('236P', { countdownFrames: 2 })
      held.run(frames)
      expect(held.getState(), frames).toMatchObject({ phase: INPUT_EXERCISE_PHASE.LISTENING, results: [] })
    }
    const again = createExercise('P', { countdownFrames: 2 })
    expect(again.run('5+P*2 5*3 5-P 5+P 5*3')).toMatchObject({ success: true, tick: 7, frames: 1, report: { analysis: { totalFrames: 1 } } })
    const release = createExercise(']P[', { countdownFrames: 2 })
    expect(release.run('5+P*2 5*3 5-P 5*3')).toMatchObject({ success: true, tick: 6, frames: 1, report: { analysis: { totalFrames: 1 } } })
  })
})

describe('input delay', () => {
  it('shifts every input and changes nothing else', () => {
    const delayFrames = 2
    const [direct, delayed] = [0, delayFrames].map((delay) => createExercise('236P', { delay }).run('2*3 3 6+P 5*6'))
    expect(delayed?.tick).toBe(direct!.tick + delayFrames)
    expect(delayed?.frames).toBe(direct?.frames)
    expect(delayed?.report?.grade).toBe(direct?.report?.grade)
    const shiftedStages = direct?.report?.stages.map((stage) => ({
      ...stage,
      parts: stage.parts.map(({ span, ...part }) => ({ ...part, span: { startTick: span.startTick + delayFrames, endTick: span.endTick + delayFrames } })),
    }))
    expect(delayed?.report?.stages).toEqual(shiftedStages)
  })

  it('gives an attempt the presses it processes', () => {
    const exercise = createExercise('P', { delay: 2, countdownFrames: 3 })
    expect(exercise.run('5 5+P 5*6')).toMatchObject({ success: true, tick: 4 })
  })
})

describe('real time', () => {
  const edge = (input: string, change: InputEdge['change'], timeMs: number, inputKind: InputEdge['inputKind'] = INPUT_EDGE_KIND.CONTROL): InputEdge => (
    { input, inputKind, change, timeMs, source: INPUT_EDGE_SOURCE.EVENT }
  )

  it('measures a motion in ms', () => {
    const report = createExercise('236P').run('2 3 6+P 5*2', [
      { sampledAtMs: 16, edges: [edge('down', 'press', 10)] },
      { sampledAtMs: 32, edges: [edge('right', 'press', 20)] },
      { sampledAtMs: 48, edges: [edge('down', 'release', 35), edge('P', 'press', 45, 'button')] },
    ])?.report
    expect(report?.durationMs).toBe(35)
    expect(createExercise('236P').run('2 3 6+P 5*2')?.report?.durationMs).toBeUndefined()
  })

  it('leaves unrelated inputs out of the measured time', () => {
    const press = createExercise('P').run('5+P 5*3', [
      { sampledAtMs: 16, edges: [edge('P', 'press', 8, 'button'), edge('K', 'release', 15, 'button')] },
    ])?.report
    expect(press?.durationMs).toBe(0)
    const motion = createExercise('236P').run('2 3 6+P 5*2', [
      { sampledAtMs: 16, edges: [edge('K', 'release', 2, 'button'), edge('down', 'press', 10)], controls: ['down'] },
      { sampledAtMs: 32, edges: [edge('right', 'press', 20)], controls: ['down', 'right'] },
      { sampledAtMs: 48, edges: [edge('down', 'release', 35), edge('P', 'press', 40, 'button'), edge('K', 'press', 47, 'button')], controls: ['right'] },
    ])?.report
    expect(motion?.durationMs).toBe(30)
  })

  it('knows what was held before the attempt and the order of its edges', () => {
    const cue = { countdownFrames: 1 }
    const tap = createExercise('236P', cue).run('2*2 3 6+P 5*3', [
      { sampledAtMs: 16, edges: [edge('down', 'press', 10)], controls: ['down'] },
      { sampledAtMs: 32, edges: [edge('right', 'release', 26), edge('right', 'press', 20)], controls: ['down'] },
    ])?.report
    expect(tap?.unseenInputs).toEqual([{ input: 'down-forward', inputKind: 'control', tick: 2, durationMs: 6 }])
    const repress = createExercise('P', cue).run('5+P*2 5-P 5+P 5*3', [
      { sampledAtMs: 16, edges: [] },
      { sampledAtMs: 32, edges: [edge('P', 'press', 28, 'button'), edge('P', 'press', 22, 'button'), edge('P', 'release', 25, 'button'), edge('P', 'release', 18, 'button')] },
    ])?.report
    expect(repress?.unseenInputs).toEqual([{ input: 'P', inputKind: 'button', change: 'release', tick: 2, durationMs: 4 }, { input: 'P', inputKind: 'button', change: 'release', tick: 2, durationMs: 3 }])
  })

  it('reports a button tap that no frame saw, and times the press that worked', () => {
    const exercise = createExercise('P')
    exercise.run('5', [{ sampledAtMs: 16, edges: [edge('P', 'press', 4, 'button'), edge('P', 'release', 9, 'button')] }])
    expect(exercise.getState()).toMatchObject({ phase: 'reading', report: { unseenInputs: [{ input: 'P', inputKind: 'button', change: 'press', tick: 1, durationMs: 5 }] } })
    const result = exercise.run('5+P 5*3', [
      { sampledAtMs: 32, edges: [edge('P', 'press', 18, 'button'), edge('P', 'release', 20, 'button'), edge('P', 'press', 28, 'button')] },
    ])
    expect(result).toMatchObject({ success: true, report: { durationMs: 0 } })
  })

  it('reports a direction no frame saw', () => {
    const exercise = createExercise('236P')
    const report = exercise.run('2 6+P 5*3', [
      { sampledAtMs: 16, edges: [edge('down', 'press', 10)] },
      { sampledAtMs: 32, edges: [edge('right', 'press', 20), edge('down', 'release', 26), edge('P', 'press', 28, 'button')] },
    ])?.report
    expect(report?.unseenInputs).toEqual([{ input: 'down-forward', inputKind: 'control', tick: 2, durationMs: 6 }])
    expect(report?.analysis.missed).toMatchObject([{ check: SEQUENCE_CHECK.MISSING_DIRECTION, inputs: { direction: DIRECTION_STEP.DOWN_FORWARD } }])
    expect(exercise.state.players[0]?.inputHistory[1]?.timing?.sampledTick).toBe(2)
  })
})
