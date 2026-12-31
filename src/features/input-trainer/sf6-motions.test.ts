import { describe, expect, it } from 'vitest'
import { INPUT_GRADE } from '@/engine/observers/graders'
import { getPickedInputs } from './exercises'
import { resolveDrillOptions, type DRILL_SIDES } from './drill-options'
import { resolveTrainerSettings } from './trainer-settings'
import { COUNTDOWN, startTestDrill, WAIT_FOR_TIMEOUT } from '@tests/drill'
import { getPracticeGame, SF6_GAME_ID } from '@tests/games'

const SF6 = getPracticeGame(SF6_GAME_ID)
const SCHEME = SF6.inputSchemes!.find(({ id }) => id === 'classic')!
const ROTATION_ID = 'rotation-p'
const DOUBLE_ROTATION_ID = 'double-rotation-p'
const LONG_ROTATION_ID = 'long-rotation-p'
const SUCCESS = 'success'
const WRONG_MOVE_TITLE_PREFIX = 'You got '
const missingDirection = (digit: string) => ({ reason: `The motion was missing ${digit}.`, cue: `Include ${digit}.` })
const MISSING_DOWN_FORWARD = missingDirection('3')
const MISSING_DOWN_BACK = missingDirection('1')
const MISSING_BUTTON_AFTER_MOTION = { reason: 'No button came after the motion.', cue: 'Press P after the motion.' }
const TWO_TRIES_REASON = 'It took 2 tries.'

function play(exerciseId: string, frames: string, side: keyof typeof DRILL_SIDES = 'p1', inputs?: string[]) {
  const exercise = SF6.inputExercises!.find(({ id }) => id === exerciseId)!
  const options = resolveDrillOptions({ reps: 1, side, delay: 0, inputs }, resolveTrainerSettings(undefined, {}), {})
  const { run, getReview } = startTestDrill({ exercise, scheme: SCHEME, game: SF6, options })
  const { result } = run(`${COUNTDOWN} ${frames} ${WAIT_FOR_TIMEOUT}`).attempts[0]!
  const { badge: { title, reason, cue, meta }, details } = getReview()
  return { move: result.success ? SUCCESS : title.replace(WRONG_MOVE_TITLE_PREFIX, ''), grade: result.report?.grade, score: result.report?.score, reason, cue, meta, details, strayDirections: result.report?.stages.flatMap((stage) => stage.strayDirections) }
}

function enter(exerciseId: string, digits: string, button = 'LP', side?: keyof typeof DRILL_SIDES) {
  const steps = [...digits]
  const last = steps.pop()!
  return play(exerciseId, [...steps.map((digit) => `${digit}*2`), `${last}+${button}`].join(' '), side).move
}

describe('SF6 motions', () => {
  const FORMS: Record<string, { valid: string[]; invalid: string[] }> = {
    'qcf-p': { valid: ['236', '4136', '4236', '41236', '21356'], invalid: ['26', '136', '426', '4126'] },
    'qcb-p': { valid: ['214', '63214'], invalid: ['24', '314'] },
    'dp-p': {
      valid: ['623', '323', '626', '636', '616', '326', '313', '316', '923', '936', '916', '6236'],
      invalid: ['236', '629', '63', '263'],
    },
    'hcb-p': { valid: ['63214', '6324', '3214', '6214', '6314'], invalid: ['624', '324', '314'] },
    'double-qcf-p': { valid: ['236236', '23626', '26236'], invalid: ['2626', '236'] },
    'double-qcb-p': { valid: ['214214', '21424', '24214'], invalid: ['2424', '214'] },
    'rotation-p': { valid: ['6248', '4268', '2468', '4628', '8642', '6247', '1397', '1937', '3197', '6294', '7264', '63214789'], invalid: ['8621', '1398', '1486', '15486', '1268', '6148', '6317', '624', '63214'] },
    'double-rotation-p': { valid: ['62486248', '6248624', '6248629', '4268426', '42684268', '24682468', '9317931', '7139713'], invalid: ['6248924', '624862', '6248'] },
    'down-down-p': { valid: ['252', '25252'], invalid: ['212', '232', '262', '3252', '251', '22'] },
  }

  for (const [exerciseId, { valid, invalid }] of Object.entries(FORMS)) {
    it(`reads the documented forms of ${exerciseId}`, () => {
      for (const side of ['p1', 'p2'] as const) expect(valid.filter((digits) => enter(exerciseId, digits, 'LP', side) !== SUCCESS), side).toEqual([])
      expect(invalid.filter((digits) => enter(exerciseId, digits) === SUCCESS)).toEqual([])
    })
  }

  it('picks between a fireball and a dragon punch', () => {
    const fireballs = ['64236', '654236', '641236', '236']
    const dragonPunches = ['6236', '2326', '651236', '23636']
    expect(fireballs.map((digits) => enter('qcf-p', digits))).toEqual(fireballs.map(() => SUCCESS))
    expect(fireballs.slice(0, -1).map((digits) => enter('dp-p', digits))).toEqual(['236P', '236P', '236P'])
    expect(dragonPunches.map((digits) => enter('dp-p', digits))).toEqual(dragonPunches.map(() => SUCCESS))
    expect(dragonPunches.map((digits) => enter('qcf-p', digits))).toEqual(dragonPunches.map(() => '623P'))
  })

  it('tells a chosen form from a longer one that contains it', () => {
    const isCounted = (exerciseId: string, frames: string, choice: string) => play(exerciseId, frames, 'p1', [choice]).move === SUCCESS
    expect(['313', '316', '326'].filter((form) => !isCounted('dp-p', `${form === '326' ? '6 ' : '2 '}${[...form].join(' ')}+LP`, form)), 'a direction before it').toEqual([])
    expect(isCounted('dp-p', '6 3 1 6+LP', '316')).toBe(true)
    expect(isCounted('dp-p', '3 2 3 6+LP', '326'), 'is 323 with one more direction').toBe(false)
    expect(isCounted('double-rotation-p', '6 2 4 8 6 2 4+LP', '6248624')).toBe(true)
    expect(play(DOUBLE_ROTATION_ID, '6 2 4 8 6 2 4 8+LP', 'p1', ['6248624']).reason).toBe('The move came out with 62486248. This drill counts only 6248624.')
    expect(isCounted('double-rotation-p', '6 2 4 8 6 2 4 8+LP', '62486248')).toBe(true)
  })

  it('gives the dragon punch after blocking', () => {
    const inputs = ['4*30 6*2 2*2 3*2 6+LP', '4*30 5*2 6*2 2*2 3*2 6+LP', '1*30 6*2 2*2 3*2 6+LP', '4*30 1*2 6*2 2*2 3*2 6+LP', '4*30 3*2 2*2 3*2 6+LP', '4*30 6*2 2*2 3+LP']
    expect(inputs.filter((frames) => play('dp-p', frames).move !== SUCCESS)).toEqual([])
    expect(inputs.filter((frames) => play('qcf-p', frames).move !== '623P')).toEqual([])
    expect(play('dp-p', '4*30 2*2 6*2 2*2 3*2 6+LP').move, 'two downs make it a super').toBe('236236P')
    for (const frames of ['4*30 2*2 3*2 6+LP', '4*30 1*2 2*2 3*2 6+LP', '4*30 5*2 2*2 3*2 6+LP']) expect(play('qcf-p', frames).move, frames).toBe(SUCCESS)
  })

  it('ranks OD moves over supers, and button pairs over motions', () => {
    expect(play('double-qcf-p', '2 3 6 5*8 2 3 6+LP+MP').move).toBe('236PP')
    expect(enter('double-qcf-p', '236236', 'LP+MP'), 'fast enough for a dragon punch').toBe('623PP')
    expect(enter('qcf-pp', '236', 'LP+MP')).toBe(SUCCESS)
    expect(enter('qcf-pp', '6236', 'LP+MP')).toBe('623PP')
    expect(enter('qcf-p', '236', 'LP+LK')).toBe('LP+LK')
    expect(enter('qcf-p', '236', 'HP+HK')).toBe('HP+HK')
    expect(enter('qcf-k', '236', 'MP+MK')).toBe('MP+MK')
  })

  it('still replaces a finished 236P with an OD move or throw on the next frame', () => {
    expect(play('qcf-p', '2 3 6+LP 6+MP').move).toBe('236PP')
    expect(play('qcf-p', '2 3 6+LP 6+LK').move).toBe('LP+LK')
    expect(play('qcf-p', '2 3 6+LP 6 6+MP').move).toBe(SUCCESS)
  })

  it('names a special of another motion as the wrong move', () => {
    expect(play('qcf-p', '2 1 4+LP').move).toBe('214P')
    expect(play('qcf-k', '2 1 4+LK').move).toBe('214K')
    expect(play('qcf-p', '4*45 6+LP').move).toBe('[4]6P')
    expect(play('qcf-k', '2*45 8+LK').move).toBe('[2]8K')
    expect(play('hcb-p', '2 1 4+LP').move).toBe('214P')
    for (const digits of ['63214', '6324', '3214', '6214', '6314']) expect(enter('hcb-p', digits), digits).toBe(SUCCESS)
  })

  it('needs the full charge for the OD version too', () => {
    const [short, full] = [44, 45]
    expect(play('charge-back-p', `4*${short} 6+LP+MP`).move).not.toBe('[4]6PP')
    expect(play('charge-back-p', `4*${full} 6+LP+MP`).move).toBe('[4]6PP')
    expect(play('charge-down-k', `2*${short} 8+LK+MK`).move).not.toBe('[2]8KK')
    expect(play('charge-down-k', `2*${full} 8+LK+MK`).move).toBe('[2]8KK')
  })

  it('ranks 720 over 360, and a motion that continues after 22 over it', () => {
    expect(play(DOUBLE_ROTATION_ID, '6 2 4 8 6 2+LP').move).toBe('6248P')
    expect(play(DOUBLE_ROTATION_ID, '6 2 4 8 6 2 4+LP+MP').move).toBe('6248PP')
    expect(play('down-down-p', '2 5 2 3 6+LP').move).toBe('236P')
  })

  it('accepts every input that a drill offers, chosen alone', () => {
    const offered = SF6.inputExercises!.flatMap((exercise) => getPickedInputs(exercise, SF6.inputMotions).choices.map((choice) => ({ ...exercise, choice })))
    expect(offered.length).toBeGreaterThan(0)
    for (const { id, input, choice } of offered) {
      const directions = choice.startsWith('[') ? `${choice[1]}*45 ${choice[3]}` : [...choice].join(' ')
      const [, button] = [['PP', 'LP+MP'], ['K', 'LK'], ['P', 'LP']].find(([suffix]) => input.endsWith(suffix!))!
      expect(play(id, `${directions}+${button}`, 'p1', [choice]), `${id} ${choice}`).toMatchObject({ move: SUCCESS })
    }
  })

  it('accepts any up direction after a vertical charge', () => {
    for (const direction of ['7', '8', '9']) expect(play('charge-down-k', `2*45 ${direction}+LK`).move, direction).toBe(SUCCESS)
    for (const direction of ['3', '9']) expect(play('charge-back-p', `4*45 ${direction}+LP`).move, direction).not.toBe(SUCCESS)
  })

  it('needs both taps of a dash to be short and direct', () => {
    expect(play('dash', '6 5 6').move).toBe(SUCCESS)
    expect(play('dash', '6 5 6+MP+MK').move).toBe('66MP+MK')
    expect(play('dash', '6*8 5*8 6').move).toBe(SUCCESS)
    for (const frames of ['6*9 5 6', '6 5*9 6', '3 6 5 6', '6 3 5 6', '6 5 3 6']) expect(play('dash', frames).move, frames).not.toBe(SUCCESS)
    expect(play('back-dash', '4*8 5*8 4').move).toBe(SUCCESS)
  })

  const LIMITS: [name: string, exerciseId: string, getFrames: (frames: number) => string, limit: number][] = [
    ['down to diagonal of 236', 'qcf-p', (frames) => `2 5*${frames - 1} 3 6+LP`, 11],
    ['diagonal to forward of 236', 'qcf-p', (frames) => `2 3*${frames} 6+LP`, 11],
    ['236 to button', 'qcf-p', (frames) => `2 3 6*${frames} 6+LP`, 9],
    ['214 to button', 'qcb-p', (frames) => `2 1 4*${frames} 4+LP`, 9],
    ['between directions of 623', 'dp-p', (frames) => `6 2*${frames} 3+LP`, 7],
    ['623 to button', 'dp-p', (frames) => `6 2 3*${frames} 3+LP`, 7],
    ['between directions of 63214', 'hcb-p', (frames) => `6 3 2*${frames} 1 4+LP`, 12],
    ['63214 to button', 'hcb-p', (frames) => `6 3 2 1 4*${frames} 4+LP`, 9],
    ['first forward to second down of 236236', 'double-qcf-p', (frames) => `2 3 6*${frames} 2 3 6+LP`, 12],
    ['first down to first forward of 236236', 'double-qcf-p', (frames) => `2 3*${frames - 1} 6 2 3 6+LP`, 10],
    ['second down to last forward of 236236', 'double-qcf-p', (frames) => `2 3 6 2*${frames - 1} 3 6+LP`, 10],
    ['second diagonal to last forward of 236236', 'double-qcf-p', (frames) => `2 3 6 2 3*${frames} 6+LP`, 9],
    ['236236 to button', 'double-qcf-p', (frames) => `2 3 6 2 3 6*${frames} 6+LP`, 9],
    ['first back to second down of 214214', 'double-qcb-p', (frames) => `2 1 4*${frames} 2 1 4+LP`, 12],
    ['214214 to button', 'double-qcb-p', (frames) => `2 1 4 2 1 4*${frames} 4+LP`, 9],
    ['the first down of 22', 'down-down-p', (frames) => `2*${frames} 5 2+LP`, 10],
    ['the neutral of 22', 'down-down-p', (frames) => `2 5*${frames} 2+LP`, 10],
    ['22 to button', 'down-down-p', (frames) => `2 5 2*${frames} 2+LP`, 10],
    ['the whole 720', 'double-rotation-p', (frames) => `6 2*${frames - 5} 4 8 6 2 4+LP`, 23],
    ['720 to button', 'double-rotation-p', (frames) => `6 2 4 8 6 2 4*${frames} 4+LP`, 23],
    ['whole turn of 360', 'rotation-p', (frames) => `6 2 4*${frames - 2} 8 8+LP`, 20],
    ['360 to button', 'rotation-p', (frames) => `6 2 4 8*${frames} 8+LP`, 20],
    ['release to forward of a charge', 'charge-back-p', (frames) => `4*45 5*${frames - 1} 6+LP`, 10],
    ['release to up of a charge', 'charge-down-k', (frames) => `2*45 5*${frames - 1} 8+LK`, 12],
    ['a back charge to the button', 'charge-back-p', (frames) => `4*45 5 6*${frames - 2} 6+LP`, 10],
    ['a back charge to the button after a late forward', 'charge-back-p', (frames) => `4*45 5*7 6*${frames - 8} 6+LP`, 10],
    ['a down charge to the button after a late up', 'charge-down-k', (frames) => `2*45 5*9 8*${frames - 10} 8+LK`, 12],
    ['up to the button of a down charge', 'charge-down-k', (frames) => `2*45 5 8*${frames} 8+LK`, 4],
  ]

  for (const [name, exerciseId, getFrames, limit] of LIMITS) {
    it(`allows ${limit} frames from ${name}`, () => {
      expect(play(exerciseId, getFrames(limit)).move).toBe(SUCCESS)
      expect(play(exerciseId, getFrames(limit + 1)).move).not.toBe(SUCCESS)
    })
  }

  it('gives what the game gave in the user\'s Eddienput tests', () => {
    expect(play('dp-p', '6 2*7 3 3+LP').move, 'each step has its own limit').toBe(SUCCESS)
    expect(play('dp-p', '6 2 3 6*7 6+LP').move).toBe(SUCCESS)
    expect(play('dp-p', '6 2 3 6*8 6+LP').move, 'only the fireball is still in time').toBe('236P')
    expect(play('qcf-p', '2 3 6+MP+MK').move).toBe('MP+MK')
    expect(play('qcf-k', '4 1 3 6+LK').move, 'without a dragon punch to clash with').toBe('LK')
    expect(play('qcf-k', '4 1 2 3 6+LK').move).toBe(SUCCESS)
    expect(play('qcb-p', '6 3 1 4+LP').move).toBe('LP')
    for (const frames of ['6 3 5 3+LP', '3 5 3 6+LP']) expect(play('dp-p', frames).move, frames).toBe(SUCCESS)
    expect(play('double-qcf-p', '2*2 3 6 5 4*8 1*2 2 3 6*2 6+HP').move, 'a half circle as the second half, 12 frames after the first').toBe(SUCCESS)
    expect(play('double-qcb-p', '2*18 5*2 4*7 5*3 2*3 3 1*2 4+LP').move, 'one diagonal, and a stray 3').toBe(SUCCESS)
  })

  it('needs the button after the motion, and the second OD button within a frame', () => {
    expect(play('qcf-p', '2 3+LP 6')).toMatchObject({ move: 'LP', reason: 'LP came before 6.', cue: 'Press LP as you reach 6.' })
    expect(play('qcf-pp', '2 3 6+LP 6+MP').move).toBe(SUCCESS)
    const missed = { move: '236P', cue: 'Press the required buttons together (PP).' }
    expect(play('qcf-pp', '2 3 6+LP 6 6+MP')).toMatchObject(missed)
    expect(play('qcf-pp', '2 3 6+LP')).toMatchObject(missed)
  })

  it.each([
    ['rotation-p', '6 2 4+LP', { cue: 'Complete the 6248 motion before pressing LP.' }],
    ['double-rotation-p', '6 2 4 8 6 2+LP', { cue: 'Complete the 62486248 motion before pressing LP.' }],
    ['dp-p', '3+LP', { cue: 'Complete the 623 motion before pressing LP.' }],
    ['dash', '6', { cue: 'Tap 6 again.' }],
    ['charge-back-p', '4*20 6', { reason: 'You held 4 for 20 frames.', cue: 'Hold 4 for at least 45 frames.' }],
    ['charge-back-p', '4*45 6', MISSING_BUTTON_AFTER_MOTION],
  ])('coaches an incomplete %s after %s', (exerciseId, frames, expected) => {
    expect(play(exerciseId, frames)).toMatchObject(expected)
  })

  it('explains every try of an attempt', () => {
    const formatFeedback = ({ reason, cue }: { reason: string; cue: string }) => `${reason} ${cue}`
    const missingDownForward = formatFeedback(MISSING_DOWN_FORWARD)
    const missingDownBack = formatFeedback(MISSING_DOWN_BACK)
    const noButton = formatFeedback(MISSING_BUTTON_AFTER_MOTION)
    const missingForward = formatFeedback(missingDirection('6'))
    const slowDownToDiagonal = 'Moving from 2 to 3 took 13 frames. The game allows 7. Move from 2 to 3 sooner.'
    const cases: [exerciseId: string, frames: string, details: string[]][] = [
      ['qcf-p', '2 6 5*20 2 3 6*11 6+LP', [missingDownForward, 'The button came 2 frames too late for 236P. Press LP as you reach 6.']],
      ['qcf-p', '2 6 5*20 2 6+LP', [missingDownForward, missingDownForward]],
      ['qcf-p', '2 3 6 5*60 2 6+LP', [noButton, missingDownForward]],
      ['qcf-p', '2 6 5*20 2 3 5*20 2 6*12 6+LP', [missingDownForward, missingForward, missingDownForward]],
      ['hcb-p', '6 2 4 5*20 6 2 1 5*12 4+LP', [missingDownBack, 'Moving from 1 to 4 took 13 frames. The game allows 12. Move from 1 to 4 sooner.']],
      ['qcf-p', '2 6 5*30 2 3 6 5*30 2 6+LP', [missingDownForward, noButton, missingDownForward]],
      ['qcf-p', '2 3 6 5*20 2 3+LP', [noButton, missingForward]],
      ['dp-p', '6 2 3 5*20 6 2 5*12 3+LP', [noButton, slowDownToDiagonal]],
      ['dp-p', '6 2 5*20 6 2 5*12 3+LP', [missingDownForward, slowDownToDiagonal]],
      ['qcf-p', '2 3 4 5*18 2 3 6', [missingForward, noButton]],
      ['qcf-p', '4*2 2*12 6*2 5*31 2*4 3*13 3+LP', [missingDownForward, 'LP came before 6. Press LP as you reach 6.']],
      ['qcf-p', '2 3 6 5*10 2 3*13 6+LP', [noButton, 'Moving from 3 to 6 took 13 frames. The game allows 11. Move from 3 to 6 sooner.']],
      ['dp-p', '6 2 3 5*8 6*2 2*13 5 5+LP', [noButton, missingDownForward]],
    ]
    for (const [exerciseId, frames, details] of cases) {
      expect(play(exerciseId, frames).details, frames).toEqual(details.map((text, index) => `Try ${index + 1}: ${text}`))
    }
    expect(play('qcf-p', '2 6 5*20 2 3 6+LP')).toMatchObject({ move: SUCCESS, reason: TWO_TRIES_REASON, details: [`Try 1: ${missingDownForward}`, 'Try 2 worked: 3 frames'] })
    expect(play(ROTATION_ID, '2 4 8 5*30 6 2 4 8+LP').details).toEqual(['Try 1: Complete the 6248 motion.', 'Try 2 worked: 4 frames'])
    for (const frames of ['6 3 2 1 4 7 8 9 6 2 4 8+LP', '6*20 2 4 8+LP']) expect(play(ROTATION_ID, frames).details.join(), frames).not.toContain('Try')
    for (const frames of ['4*10 2 6+LP', '2*10 5*20 2 6+LP']) expect(play('qcf-p', frames), 'one direction is not a try').toMatchObject({ details: [], ...MISSING_DOWN_FORWARD })
  })

  it('counts a try that the player gave up midway', () => {
    expect(play('qcf-k', '2*3 6*2 5*5 3*4 2*11 3*4 6*1 6+LK')).toMatchObject({ move: SUCCESS, details: [expect.stringContaining('Try 1: '), expect.stringContaining('Try 2 worked: ')] })
    expect(play('hcb-p', '6*7 5*3 4*4 3*9 2*4 1*2 4*2 4+LP'), 'a short neutral after a direction that fits').toMatchObject({ move: SUCCESS, details: [] })
  })

  it('does not count movement before a clean motion as a try', () => {
    const cases: [exerciseId: string, frames: string][] = [
      ['qcf-p', '2*10 5*60 6*20 5*60 2 3 6+LP'],
      ['dp-p', '6 5*60 6 5*60 6 2 3+LP'],
      ['dp-p', '6*10 5*30 6*10 5*30 6 2 3+LP'],
      ['dp-p', '6*10 4*3 5*2 2*3 6*2 2*2 3+LP'],
      ['qcb-p', '2*10 5*30 4*10 5*30 2 1 4+LP'],
      ['qcb-p', '2*10 6*3 5*3 1*2 2*2 1*2 4+LP'],
      ['hcb-p', '6*20 4*2 5*3 6 3 2 1 4+LP'],
      ['hcb-p', '3*20 5*60 2*20 4*10 5*60 6 3 2 1 4+LP'],
    ]
    for (const [exerciseId, frames] of cases) {
      const { move, reason, details } = play(exerciseId, frames)
      expect({ move, details }, frames).toEqual({ move: SUCCESS, details: [] })
      expect(reason, frames).not.toBe(TWO_TRIES_REASON)
    }
  })

  it('counts a failed try however soon the player restarts', () => {
    for (const frames of ['6*2 1*2 5*2 6 3 2 1 4+LP', '6*2 1*2 5*20 6 3 2 1 4+LP', '6*2 2*20 6*2 3 2 1 4+LP']) {
      expect(play('hcb-p', frames), frames).toMatchObject({ move: SUCCESS, reason: TWO_TRIES_REASON })
    }
    expect(play('hcb-p', '6*5 2*20 6*2 5*12 6 3 2 1 4+LP').details[0], 'the next opening does not hide 6214').toContain(MISSING_DOWN_BACK.reason)
  })

  it('names the slow step, not a direction that the player entered', () => {
    const cases: [exerciseId: string, frames: string, reason: string][] = [
      ['dp-p', '6*2 2*9 3*2 6+LP', 'Moving from 2 to 3 took 9 frames. The game allows 7.'],
      ['dp-p', '6*2 2*14 3*2 6+LP', 'Moving from 2 to 3 took 14 frames. The game allows 7.'],
      ['double-qcf-p', '2*2 3*2 6*13 2*2 6+LP', 'Moving from 6 to 2 took 13 frames. The game allows 12.'],
      ['double-qcf-p', '2 5*12 3 2+LP', 'Moving from 2 to 3 took 13 frames. The game allows 9.'],
      ['double-qcf-p', '2 3 6 2*12 3*2 6+LP', 'Moving from 2 to 3 took 12 frames. The game allows 9.'],
    ]
    for (const [exerciseId, frames, reason] of cases) expect(play(exerciseId, frames), frames).toMatchObject({ reason, details: [] })
  })

  it('names the skipped direction when the player overshoots or repeats the skip', () => {
    for (const frames of ['2*2 6*2 3+LP', '2*2 6*2 3*3']) expect(play('qcf-p', frames), frames).toMatchObject(MISSING_DOWN_FORWARD)
    expect(play('double-qcf-p', '2*2 6*2 2*2 6+LP')).toMatchObject(MISSING_DOWN_FORWARD)
    for (const [exerciseId, digits] of [['qcb-p', '2 4 1'], ['hcb-p', '6 2 4 1'], ['double-qcb-p', '2 4 2 4']] as const) {
      expect(play(exerciseId, `${digits}+LP`), digits).toMatchObject(MISSING_DOWN_BACK)
    }
    expect(play('dp-p', '6 3 2+LP'), '3 already fits the middle step').toMatchObject({ reason: 'LP came before 3.' })
  })

  it('asks only for a direction that every form still needs', () => {
    const cases: [exerciseId: string, frames: string, expected: { reason: string; cue: string }][] = [
      ['hcb-p', '6*2 2*2', MISSING_DOWN_BACK],
      ['hcb-p', '6 2 5*15 5+LP', MISSING_DOWN_BACK],
      ['hcb-p', '6*2 3*2 1*2', missingDirection('4')],
      ['qcf-p', '4*10 2*10 5*40', MISSING_DOWN_FORWARD],
      ['double-qcf-p', '2 6 5*20', missingDirection('2')],
      ['double-qcf-p', '2 3 6 2 6', MISSING_BUTTON_AFTER_MOTION],
    ]
    for (const [exerciseId, frames, expected] of cases) expect(play(exerciseId, frames), frames).toMatchObject(expected)
    expect(play('hcb-p', '6 2+LP')).toMatchObject(MISSING_DOWN_BACK)
    expect(play('hcb-p', '6 3 2 1 4 5*20 6 2+LP'), 'the same mistake after a finished motion').toMatchObject(MISSING_DOWN_BACK)
    expect(play('dp-p', '6 5*10 6 2 5*10 9+LP'), 'the skip opened the next try').toMatchObject({ reason: 'LP came before 3.' })
  })

  it('does not call a direction that fits the motion stray', () => {
    for (const [exerciseId, frames] of [['hcb-p', '6*2 1*3 4+LP'], ['double-qcf-p', '2*2 3*2 6*2 3*2 6*3'], ['qcf-p', '2*2 6*2 3+LP']] as const) {
      expect(play(exerciseId, frames).strayDirections, frames).toEqual([])
    }
  })

  it('explains the try that got furthest, not another form of the motion', () => {
    expect(play('qcf-p', '2 3*13 4 6 6+LP')).toMatchObject({ reason: 'Moving from 3 to 6 took 14 frames. The game allows 11.', details: [] })
    expect(play('qcf-p', '2 3 4*20 6 6+LP')).toMatchObject({ reason: 'Moving from 3 to 6 took 21 frames. The game allows 11.', details: [] })
    expect(play('qcf-k', '4*4 2*4 3*5 2*5 5*3 5+LK')).toMatchObject({ reason: 'LK came before 6.', details: [] })
    expect(play('qcf-p', '4 6 5*15 2*3')).toMatchObject({ ...missingDirection('2'), details: [] })
  })

  it('grades every direction of a turn, diagonals included', () => {
    expect(play(ROTATION_ID, '6*4 2*4 4*4 8*3 8+LP')).toMatchObject({ grade: INPUT_GRADE.GOOD })
    expect(play(ROTATION_ID, '6*2 3*2 2*2 1*2 4*2 7 8+LP')).toMatchObject({ grade: INPUT_GRADE.NEAR_PERFECT })
    expect(play(ROTATION_ID, '6*3 3*3 2*3 1*3 4*3 7+LP')).toMatchObject({ grade: INPUT_GRADE.GOOD })
    expect(play(ROTATION_ID, '1 3 9 7+LP')).toMatchObject({ grade: INPUT_GRADE.PERFECT })
    expect(play(ROTATION_ID, '6 2 4 7*2 8+LP')).toMatchObject({ reason: 'LP was 2 frames late.', cue: 'Press LP as you reach 7.', strayDirections: [] })
    expect(play(DOUBLE_ROTATION_ID, '6 2 4 8 6 2 4+LP')).toMatchObject({ grade: INPUT_GRADE.PERFECT })
    expect(play(DOUBLE_ROTATION_ID, '6 3 2 1 4 7 8 9 6 3 2 1 4+LP'), 'each turn can use its own directions').toMatchObject({ grade: INPUT_GRADE.PERFECT })
  })

  it('counts directions that lead away from the next one as a delay', () => {
    expect(play(ROTATION_ID, '6 2 3 2 1 4 8+LP').grade).not.toBe(INPUT_GRADE.PERFECT)
    expect(play(ROTATION_ID, '6 2 3 2 3 2 1 4 8+LP')).toMatchObject({ grade: INPUT_GRADE.GOOD })
  })

  it('does not grade how long forward is held in 4268', () => {
    for (const inputs of [undefined, ['4268']]) {
      expect(play(ROTATION_ID, '4 2 6 8+LP', 'p1', inputs)).toMatchObject({ grade: INPUT_GRADE.PERFECT })
      expect(play(ROTATION_ID, '4 2 6*17 8+LP', 'p1', inputs)).toMatchObject({ grade: INPUT_GRADE.PERFECT, reason: 'You held 6 for 17 frames.' })
      expect(play(ROTATION_ID, '4 2 6*17 8+LP', 'p2', inputs)).toMatchObject({ grade: INPUT_GRADE.PERFECT })
      expect(play(ROTATION_ID, '4 2*6 6*10 8+LP', 'p1', inputs)).toMatchObject({ grade: INPUT_GRADE.FAIR, reason: '2 to 6 was 5 frames slow.' })
      expect(play(ROTATION_ID, '4 1 2 3 6*10 9+LP', 'p1', inputs)).toMatchObject({ grade: INPUT_GRADE.PERFECT })
    }
    expect(play(ROTATION_ID, '6 2 4*10 8+LP'), 'only forward in 4268').toMatchObject({ grade: INPUT_GRADE.SLOPPY })
  })

  it('grades 4268 by the pace of its other directions, with or without diagonals', () => {
    const grades = [INPUT_GRADE.PERFECT, INPUT_GRADE.NEAR_PERFECT, INPUT_GRADE.GOOD, INPUT_GRADE.GOOD, INPUT_GRADE.GOOD]
    for (const inputs of [undefined, ['4268']]) {
      const grade = (frames: string) => play(ROTATION_ID, frames, 'p1', inputs).grade
      expect([1, 2, 3, 4, 5].map((pace) => grade(`4*${pace} 2*${pace} 6*${19 - pace} 8+LP`))).toEqual(grades)
      expect([1, 2, 3, 4, 5].map((pace) => grade(`4*${pace} 1*${pace} 2*${pace} 3*${pace} 6*${19 - 3 * pace} 9+LP`))).toEqual(grades)
    }
  })

  it('asks for the longest turn in the long full circle', () => {
    const long = (down: number, forward: number) => play(LONG_ROTATION_ID, `4 2*${down} 6*${forward} 8+LP`)
    expect(long(1, 18)).toMatchObject({ grade: INPUT_GRADE.PERFECT, reason: 'You held 6 for 18 frames.', details: [] })
    expect(long(4, 15)).toMatchObject({ grade: INPUT_GRADE.GOOD })
    expect(long(7, 12)).toMatchObject({ grade: INPUT_GRADE.FAIR })
    expect(long(1, 12)).toMatchObject({ grade: INPUT_GRADE.GOOD, reason: 'Hold of 6 was 6 frames too short.', cue: 'Hold 6 longer.' })
    expect(long(1, 3)).toMatchObject({ grade: INPUT_GRADE.SLOPPY })
    expect(long(1, 19).move, 'the game ignores a longer turn').not.toBe(SUCCESS)
    expect(play(LONG_ROTATION_ID, '4*3 1 2 3 6*16 9+LP')).toMatchObject({ grade: INPUT_GRADE.PERFECT })
    expect(play(LONG_ROTATION_ID, '4 2 6*8 3 6*9 8+LP')).toMatchObject({ grade: INPUT_GRADE.PERFECT, score: 100, reason: 'You held 6 for 17 frames.' })
    expect(play(ROTATION_ID, '4 2 6*8 3 6*9 8+LP')).toMatchObject({ grade: INPUT_GRADE.PERFECT, score: 100 })
    expect(play(ROTATION_ID, '4 2 6*8 3 6*8 8+LP')).toMatchObject({ grade: INPUT_GRADE.PERFECT, score: 100, reason: 'You held 6 for 16 frames.' })
    expect(play(LONG_ROTATION_ID, '6 2 4 8+LP').reason).toBe('The move came out with 6248. This drill counts only 4268.')
  })

  it('follows the asked order past directions that do not belong to it', () => {
    expect(play(LONG_ROTATION_ID, '4 2 8 6*17 8+LP')).toMatchObject({ grade: INPUT_GRADE.NEAR_PERFECT, reason: '2 to 6 was 1 frame slow.' })
    expect(play(LONG_ROTATION_ID, '4 2 8 6*12 8+LP')).toMatchObject({ grade: INPUT_GRADE.GOOD, reason: 'Hold of 6 was 5 frames too short.', cue: 'Hold 6 longer.' })
    expect(play(LONG_ROTATION_ID, '4 1 2 3 9 6*8 9 8+LP').cue).toBe('Hold 6 longer.')
    expect(play(LONG_ROTATION_ID, '4 6 2 6 8+LP')).toMatchObject({ grade: INPUT_GRADE.SLOPPY, cue: 'Hold 6 longer.' })
  })

  it('shows no false flaws in a turn that was too slow', () => {
    for (const exerciseId of [ROTATION_ID, LONG_ROTATION_ID]) {
      const { move, details, strayDirections } = play(exerciseId, '4 1 2 3 6*20 9 8+LP')
      expect(move, exerciseId).not.toBe(SUCCESS)
      expect(strayDirections, exerciseId).toEqual([])
      expect(details.filter((detail) => /slow|Stray/.test(detail)), exerciseId).toEqual([])
    }
  })

  it('names the limit of the motion that was missed', () => {
    expect(play('dp-p', '6 2*8 3+LP')).toMatchObject({ reason: 'Moving from 2 to 3 took 8 frames. The game allows 7.', cue: 'Move from 2 to 3 sooner.' })
    expect(play(ROTATION_ID, '6 2 4*19 8+LP')).toMatchObject({ reason: 'After its first direction, the motion took 21 frames. The game allows 20.', cue: 'Complete the motion faster.' })
    expect(play(DOUBLE_ROTATION_ID, '6 2 4 8 6 2*19 4+LP')).toMatchObject({ move: '6248P', reason: 'After its first direction, the motion took 24 frames. The game allows 23.' })
    expect(play(ROTATION_ID, '6*30 2 4 8 5*20 5+LP'), 'the turn itself was in time').toMatchObject({ reason: 'It came 1 frame too late for 6248P.' })
    expect(play('hcb-p', '6 2 4+LP')).toMatchObject(MISSING_DOWN_BACK)
    for (const frames of ['2 6+LP', '2 6*15 6+LP', '2*15 6*10 6+LP', '2 6 5*12 5+LP', '2 5*12 6+LP', '2 5*12 6*12 6+LP']) {
      expect(play('qcf-p', frames), frames).toMatchObject(MISSING_DOWN_FORWARD)
    }
    expect(play('hcb-p', '6 3 2 4*10 4+LP'), 'a valid form with a late button').toMatchObject({ reason: 'It came 1 frame too late for 63214P.' })
    expect(play('hcb-p', '6 5*12 2 4+LP')).toMatchObject(MISSING_DOWN_BACK)
    expect(play('double-qcf-p', '2 6 5*12 2 6+LP')).toMatchObject(MISSING_DOWN_FORWARD)
    for (const [exerciseId, frames] of [['qcf-p', '2 3 5*12 6+LP'], ['hcb-p', '6 5*12 2 1 4+LP'], ['hcb-p', '6 2 1 5*12 4+LP'], ['double-qcf-p', '2 3 6 2 5*12 6+LP'], ['double-qcf-p', '2 6 2 3 5*12 6+LP']] as const) {
      expect(play(exerciseId, frames).reason, frames).toMatch(/^Moving from \d to \d took 1\d frames/)
    }
    for (const frames of ['2 6 2 3 6*13 6+LP', '2 3 6 2 6*13 6+LP']) expect(play('double-qcf-p', frames), frames).toMatchObject({ reason: 'It came 4 frames too late for 236236P.' })
    expect(play('qcf-p', '2 3 6*10 6+LP'), 'only the button is wrong').toMatchObject({ reason: 'It came 1 frame too late for 236P.' })
    expect(play('hcb-p', '3 2 1+LP')).toMatchObject({ reason: 'LP came before 4.', cue: 'Press LP as you reach 4.' })
    expect(play('qcf-p', '4 5+LP')).toMatchObject({ reason: 'The motion was missing 2.', cue: 'Include 2.' })
  })
})
