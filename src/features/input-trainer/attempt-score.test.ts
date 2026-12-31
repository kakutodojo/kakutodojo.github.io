import { describe, expect, it } from 'vitest'
import type { InputExercise } from '@/features/training/types'
import { COUNTDOWN, ONE_FRAME_BEFORE_GO, startTestDrill, WAIT_FOR_TIMEOUT } from '@tests/drill'
import { getPracticeGame, SF6_GAME_ID, TEST_INPUT_READER } from '@tests/games'
import { resolveDrillOptions, type DrillSearch } from './drill-options'
import type { DrillGame } from './drill-session'
import { resolveTrainerSettings } from './trainer-settings'

const SF6 = getPracticeGame(SF6_GAME_ID)
const FIREBALL_INPUT = '236P'
const ROTATION_INPUT = '6248P'
const DRIVE_RUSH_INPUT = '66MP+MK'
const SCHEME = SF6.inputSchemes!.find(({ id }) => id === 'classic')!

function startDrill(move: string | Partial<InputExercise>, search: DrillSearch = {}, game: DrillGame = SF6) {
  const written = typeof move === 'string' ? { input: move } : move
  const listed = SF6.inputMoves!.find(({ input }) => input === written.input)
  const exercise = { ...listed, id: 'drill', name: 'Drill', input: '', ...written }
  const options = resolveDrillOptions({ reps: 1, delay: 0, ...search }, resolveTrainerSettings(undefined, {}), {})
  return startTestDrill({ exercise, scheme: SCHEME, game, options })
}

function score(move: string | Partial<InputExercise>, frames: string, search?: DrillSearch, game?: DrillGame) {
  return startDrill(move, search, game).run(`${COUNTDOWN} ${frames} ${WAIT_FOR_TIMEOUT}`).attempts[0]!.score
}

describe('scoreAttempt', () => {
  it('scores a miss by what is left to fix', () => {
    expect(score(FIREBALL_INPUT, '2 3 6+LP')).toBe(100)
    expect(score(FIREBALL_INPUT, '5')).toBe(0)
    const misses: [frames: string, expected: number][] = [
      ['2 6+LP', -20],
      ['2 3 6+LK', -40],
      ['2 3 6', -40],
      ['2 1 4+LP', -40],
      ['5+LP', -60],
      ['2 1 4+LK', -80],
      ['5+LK', -100],
      ['8+LK', -100],
      ['4*3', -100],
    ]
    expect(misses.map(([frames]) => [frames, score(FIREBALL_INPUT, frames)])).toEqual(misses)
  })

  it('scores the other motions by their own directions', () => {
    const misses: [move: string, frames: string, expected: number][] = [
      ['623P', '6 2+LP', -20],
      ['63214PP', '4 1 2 3 6+LP+MP', -45],
      ['63214PP', '6 3 2 1 4+LP', -20],
      [ROTATION_INPUT, '6 3 2 1 4+LP', -15],
      [ROTATION_INPUT, '4 2 6 8+LK', -40],
      ['62486248P', '6 2 4 8 6 2+LP', -9],
      ['62486248P', '6 2 4 8+LP', -26],
      ['236236P', '2 3 6+LP', -24],
      ['236236P', '2 1 4 2 1 4+LP', -36],
      ['22P', '2+LP', -30],
      ['LP+LK', '5+LP', -50],
      ['66', '6', -50],
      ['66', '4 5 4', -100],
    ]
    expect(misses.map(([move, frames]) => [move, frames, score(move, frames)])).toEqual(misses)
  })

  it('follows a full circle one way around when the game lists no directions for it', () => {
    const misses: [frames: string, expected: number][] = [
      ['6 3 2 1 4 7 8+LK', -40],
      ['6 3 2 1 4+LP', -15],
      ['6 3 2+LP', -30],
      ['6 2 4 6+LP', -15],
      ['6 4 2 8+LP', -30],
      ['3 1 7 9+LP', -15],
      ['6 3 2 3 6+LP', -30],
      ['5+LP', -60],
    ]
    const turn = (frames: string) => score({ input: ROTATION_INPUT, rotation: true }, frames, {}, { inputReader: TEST_INPUT_READER })
    expect(turn('6 2 4 8+LP')).toBe(100)
    expect(misses.map(([frames]) => [frames, turn(frames)])).toEqual(misses)
  })

  it('takes a point for every frame, up to a limit', () => {
    const late = (frames: number) => score(FIREBALL_INPUT, `2 3 6*${SF6.inputReader.lateButtonFrames + frames} 6+LP`)
    expect([1, 2, 5, 8, 15].map((frames) => late(frames))).toEqual([-1, -2, -5, -8, -8])
    expect(score(ROTATION_INPUT, '6*2 2*2 4*18 8+LP')).toBe(-1)
    expect(score(FIREBALL_INPUT, '2 3+LP 6'), 'the button came first').toBe(-1)
    expect(score(FIREBALL_INPUT, '2 3+LP 3*3 6')).toBe(-4)
    expect(score(FIREBALL_INPUT, '2 3+LP 3*20 6'), 'too late to belong to the button').toBe(-20)
    expect(score(FIREBALL_INPUT, '2 3+LK 6'), 'the wrong button is not early').toBe(-60)
  })

  it('counts the missing part of a charge', () => {
    const charge = (frames: number) => score('[4]6P', `4*${frames} 6+LP`)
    expect([38, 20, 2].map((frames) => charge(frames))).toEqual([-5, -17, -29])
    expect(score('[4]6P', '6+LP')).toBe(-30)
    expect(score('[4]6P', '4*46 6*2 6+LK')).toBe(-40)
  })

  it('is mild when the input was right but did not count', () => {
    expect(score(FIREBALL_INPUT, '6 2 3 6+LP'), 'a dragon punch came out').toBe(-10)
    expect(score(FIREBALL_INPUT, '2 3 6+HP', { buttons: ['LP'] }), 'the wrong strength').toBe(-20)
    expect(score(FIREBALL_INPUT, '2 3 6+HP 6 6+LP', { buttons: ['LP'] }), 'the right one after it').toBe(-20)
  })

  it('keeps the score of a move that is below the minimum', () => {
    const retry = '2 3 5*20 2 3 6+LP'
    const strict = { minScore: 90 }
    expect(score(FIREBALL_INPUT, retry)).toBe(80)
    expect(score(FIREBALL_INPUT, retry, strict)).toBe(80)
    expect(score(FIREBALL_INPUT, '2 6+LP', strict), 'no move came out').toBe(-20)
  })

  it('counts a try that ended long before the button as another one', () => {
    expect(score(FIREBALL_INPUT, '2 3 6 5*20 5+LP')).toBe(-8)
    expect(score(FIREBALL_INPUT, '2 3 6 5*30 5+LP')).toBe(-8)
    expect(score(FIREBALL_INPUT, '2 3 6 5*31 5+LP')).toBe(-60)
    expect(score(FIREBALL_INPUT, '2 3 6 5*40 5+LP')).toBe(-60)
    expect(score(FIREBALL_INPUT, '2 3 6 5*40 4*3'), 'the best try counts when nothing came out').toBe(-40)
  })

  it('scores a combo by how far it got', () => {
    const combo = { input: 'LP > LP > 236P', stageGaps: [undefined, { min: 4, max: 12 }, { min: 4, max: 20 }] }
    const [first, second] = ['5+LP 5-LP 5*4', '5+LP 5-LP 5*2']
    const ends: [frames: string, expected: number][] = [
      ['5+HK', -100],
      ['5+LP', -67],
      [`${first} 5+HK`, -67],
      [`${first} ${second}`, -33],
      [`${first} ${second} 2 3 6+LK`, -13],
    ]
    expect(ends.map(([frames]) => [frames, score(combo, frames)])).toEqual(ends)
    expect(score(combo, `${first} ${second} 2 3 6+LP`)).toBeGreaterThan(0)
    expect(score(combo, '5+LP 5-LP 5*11 5+LP'), 'a late second part').toBe(-34)
    expect(score(combo, '5+LP 5-LP 5 5+LP'), 'an early second part').toBe(-34)
    expect(score(combo, `${first} ${second} 2 3 6*25 6+LP`)).toBe(-8)
  })

  it('scores a part that needs neutral by its button', () => {
    const combo = { input: '5LP > 5LP > 236P', stageGaps: [undefined, { min: 4, max: 12 }, { min: 4, max: 20 }] }
    const misses: [frames: string, expected: number][] = [
      ['5+HK', -100],
      ['6 5*40 5+HK', -100],
      ['2+LP', -87],
      ['5+LP', -67],
      ['5+LP 5-LP 5*11 5+LP', -34],
      ['5+LP 5-LP 5*13 5+LP', -36],
    ]
    expect(misses.map(([frames]) => [frames, score(combo, frames)])).toEqual(misses)
  })

  it('adds up all the limits that a double tap breaks', () => {
    const misses: [move: string, frames: string, expected: number][] = [
      ['22P', '2 5*11 2+LP', -1],
      ['22P', '2 5*19 2+LP', -8],
      ['22P', '2 5*20 2+LP', -8],
      ['22P', '2*12 5*12 2+LP', -4],
      ['66', '6 5*10 6', -2],
      ['66', '6*12 5*3 6', -4],
    ]
    expect(misses.map(([move, frames]) => [move, frames, score(move, frames)])).toEqual(misses)
  })

  it('counts a press once', () => {
    const held = (holdDurations: number, frames: string) => score({ input: '236P+[LP]', holdDurations }, frames)
    expect(held(8, '2 3 6+LP 6*3 6-LP'), 'one of two buttons').toBe(-20)
    expect(held(25, '2 3 6+LP+MP 6*21 6-LP-MP'), 'both, with a short hold').toBe(-2)
  })

  it('scores a hold by its longest press', () => {
    const hold = { input: '236[LP]', holdDurations: 25 }
    expect(score(hold, '2 3 6+LP 6*4 6-LP')).toBe(-32)
    expect(score(hold, '2 3 6+LP 6*4 6-LP 6 6+LP 6*18 6-LP')).toBe(-10)
  })

  it('scores a dash that cancels a move by both of its halves', () => {
    const misses: [frames: string, expected: number][] = [['5+MP+MK', -60], ['6 5 6', -40], ['6 5 6+MP', -20], ['8+LK', -90]]
    expect(misses.map(([frames]) => [frames, score(DRIVE_RUSH_INPUT, frames)])).toEqual(misses)
  })

  it('reads a cancel up to its last direction', () => {
    const parry = '5+MP+MK 5-MP-MK'
    const misses: [frames: string, expected: number][] = [
      [`${parry} 5*8 6 5 6`, -1],
      [`${parry} 5*10 6 5 6`, -3],
      [`${parry} 6 5*9 6`, -1],
      [`${parry} 5*5 6`, -30],
      [parry, -60],
    ]
    expect(misses.map(([frames]) => [frames, score(DRIVE_RUSH_INPUT, frames)])).toEqual(misses)
  })

  it('does not count a held direction as the next input', () => {
    for (const frames of ['6', '6*2', '6*5', '6*200', '6*3 5 5+LP']) expect(score('66', frames), frames).toBe(-50)
    const chain = { input: '236P > 236K', stageGaps: [undefined, { min: 1, max: 20 }] }
    expect(score(chain, '2 3 6+LP 6*30')).toBe(-50)
    expect(score({ input: 'LP > 236K', stageGaps: [undefined, { min: 1, max: 30 }] }, '2 2+LP 2*3 3 6'), 'a motion can open with a held direction').toBe(-20)
  })

  it('ignores inputs after a timeout', () => {
    for (const [frames, expected] of [['2 3', -60], ['4', -100]] as const) {
      const { run } = startDrill(FIREBALL_INPUT, { reps: 2 })
      expect(run(`${COUNTDOWN} ${frames} ${WAIT_FOR_TIMEOUT}`).attempts[0]!.score).toBe(expected)
      const { attempts } = run('2 3 6+LP 5-LP 5*20')
      expect(attempts[0]!.runs.some(({ held }) => held.includes('LP')), 'the history still shows them').toBe(true)
      expect(attempts[0]!.score).toBe(expected)
    }
  })

  it('needs a new press of a button that was held before the start', () => {
    const { run } = startDrill(FIREBALL_INPUT)
    expect(run(`${ONE_FRAME_BEFORE_GO} 5+LP 2 3 6 ${WAIT_FOR_TIMEOUT}`).attempts[0]!.score).toBe(-40)
    expect(startDrill(FIREBALL_INPUT).run(`${ONE_FRAME_BEFORE_GO} 5+LP 2 3 6 6-LP 5*9 5+LP ${WAIT_FOR_TIMEOUT}`).attempts[0]!.score, 'pressed again').toBe(-2)
  })

  it('scores a release by the release', () => {
    const release = { input: '236]LP[' }
    expect(score(release, '5+LP 5*12 2 3 6 5*9 5-LP')).toBe(-1)
    expect(score(release, '5+LP 5*12 2 3 6'), 'never released').toBe(-40)
  })

  it('counts only the closest of several ways to finish the motion', () => {
    expect(score(ROTATION_INPUT, '6 2 4 8 6*19 2 5*5 5+LP')).toBe(-1)
  })

  it('scores a miss against the closest of the inputs that the drill counts', () => {
    const wrongOrder = (inputs: string[], frames = '6 2 4 8+LP') => score(ROTATION_INPUT, frames, { inputs })
    expect(wrongOrder(['4268'])).toBe(-30)
    expect(wrongOrder(['2486'])).toBe(-15)
    expect(wrongOrder(['4268', '2486'])).toBe(-15)
    expect(wrongOrder(['4268', '2684'])).toBe(-30)
    expect(wrongOrder(['4268', '2486'], '4 2 8 6+LP'), 'each miss has its own closest input').toBe(-15)
    expect(score(FIREBALL_INPUT, '2 3 6+LK', { inputs: ['236', '4136'] }), 'only the button is wrong').toBe(-40)
  })

  it('scores a miss against the inputs that the drill counts', () => {
    const misses: [frames: string, expected: number][] = [
      ['6 2 4 8+LP', -30],
      ['4 2 8+LP', -15],
      ['4 2 6', -55],
      ['6 2 4', -85],
      ['4 2 6*19 8+LP', -1],
    ]
    expect(misses.map(([frames]) => [frames, score(ROTATION_INPUT, frames, { inputs: ['4268'] })])).toEqual(misses)
    expect(score(FIREBALL_INPUT, '2 3 6+LP', { inputs: ['4136'] })).toBe(-30)
    expect(score(FIREBALL_INPUT, '4 1 3 6+LP', { inputs: ['236'] })).toBe(-20)
  })

  it('keeps the full turn deadline when an ordered rotation exceeds a step gap', () => {
    const longRotation = SF6.inputExercises!.find(({ id }) => id === 'long-rotation-p')!
    expect(score(longRotation, '4 2*7 6*20 8+LP')).toBe(-8)
    expect(score(longRotation, '4 2*7 6*21 8+LP')).toBe(-8)
    expect(score(longRotation, '4 2*3 6*21 8+LP')).toBe(-5)
  })

  it('adds independent timing mistakes without double-counting a short hold', () => {
    expect(score('[4]6P', '4*40 6+LP')).toBe(-3)
    expect(score('[4]6P', '4*40 5*20 6+LP')).toBe(-11)
    expect(score(FIREBALL_INPUT, '2 3 5*20 6+LK')).toBe(-48)
  })

  it('respects direction-group boundaries between turns of a double rotation', () => {
    expect(score('62486248P', '6 2 4 7 8 6 2+LK')).toBe(-49)
  })

  it('splits direction-only dash tries across long neutral pauses', () => {
    expect(score('66', '6 5*30 6')).toBe(-8)
    expect(score('66', '6 5*31 6')).toBe(-50)
    expect(score('66', '6 5*120 6')).toBe(-50)
  })

  it('does not credit charge frames held after a wrong move', () => {
    expect(score('[4]6P', '4*38 4+LP 4*7')).toBe(score('[4]6P', '4*38 4+LP'))
  })

  it('caps a partial stage miss at skipping the stage and uses the previous hold end', () => {
    const neutralHold = { input: 'LP > 5[LP] > 236P', holdDurations: [undefined, 25, undefined], stageGaps: [undefined, { min: 1, max: 12 }, { min: 1, max: 20 }] }
    expect(score(neutralHold, '5+LP 5-LP 5*4 2+LP 5-LP')).toBeGreaterThanOrEqual(-67)
    const afterHold = { input: '[LP] > 236P', holdDurations: [15, undefined], stageGaps: [undefined, { min: 1, max: 20 }] }
    expect(score(afterHold, '5+LP 5*5 2+LP 3+LP 6+LP 6*6 6-LP 6+LP')).toBe(-30)
  })
})
