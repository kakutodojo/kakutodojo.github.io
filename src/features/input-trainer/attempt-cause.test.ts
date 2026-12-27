import { describe, expect, it } from 'vitest'
import { DIRECTION_STEP, NEUTRAL_NUMPAD_DIRECTION } from '@/engine/implementations/2d/directions'
import { LENIENCY } from '@/engine/implementations/2d/sequence/leniency'
import { createFrameInputSource, parseFrames } from '@/engine/implementations/2d/sequence/test-harness'
import { DEFAULT_COUNTDOWN_FRAMES, DEFAULT_TIMEOUT_FRAMES } from '@/engine/implementations/game-modes/input-exercise-goal'
import { INPUT_GRADE } from '@/engine/observers/input-quality'
import type { InputExercise, InputScheme } from '@/features/training/types'
import { DEFAULT_I18N } from '@/i18n/messages'
import { createCommandNotation } from '@/lib/notation-format'
import { NOTATION_PROFILES } from '@/lib/notation-profiles'
import { ATTEMPT_CAUSE_KIND } from './attempt-cause'
import { getAttemptReview } from './drill-feedback'
import { DRILL_SIDES, resolveDrillOptions } from './drill-options'
import { createDrill, type DrillGame } from './drill-session'
import { resolveTrainerSettings } from './trainer-settings'
import { getPracticeGame, SF6_GAME_ID, TEST_INPUT_READER } from '@tests/games'

const SF6 = getPracticeGame(SF6_GAME_ID)
const PLAIN_GAME: DrillGame = { inputReader: TEST_INPUT_READER }
const CLASSIC = SF6.inputSchemes!.find(({ id }) => id === 'classic')!
const NOTATION = createCommandNotation(NOTATION_PROFILES.numpad, CLASSIC)
const COUNTDOWN = `${NEUTRAL_NUMPAD_DIRECTION}*${DEFAULT_COUNTDOWN_FRAMES} `
const WAIT_FOR_TIMEOUT = `${NEUTRAL_NUMPAD_DIRECTION}*${DEFAULT_TIMEOUT_FRAMES + 1}`
const QUARTER_CIRCLE_FORWARD = { id: 'qcf', name: 'QCF', input: '236P' } satisfies InputExercise
const CHAIN_WITH_EARLY_PRESS_WINDOW = {
  id: 'chain',
  name: 'Chain',
  input: 'MP > LK',
  stageGaps: { min: 10, max: 20 },
} satisfies InputExercise
const FORWARD_DASH = SF6.inputExercises!.find(({ id }) => id === 'dash')!
const DRAGON_PUNCH = SF6.inputExercises!.find(({ id }) => id === 'dp-p')!
const DOUBLE_DOWN_PUNCH = SF6.inputExercises!.find(({ id }) => id === 'down-down-p')!
const OVERDRIVE_FIREBALL = SF6.inputExercises!.find(({ id }) => id === 'qcf-pp')!
const SLOW_TRANSITION_CUE = 'Move from 3 to 6 sooner.'
const TAP_DOWN_SOONER_CUE = 'Tap 2 again sooner.'
const FOLLOW_UP_SOONER_CUE = 'Press the follow-up sooner.'
const IGNORED_EARLY_PRESS_REASON = 'The second LK worked. The first came 4 frames too early and was ignored.'

function runExercise(
  exercise: InputExercise,
  frames: string,
  game: DrillGame = SF6,
  scheme: Pick<InputScheme, 'actions' | 'buttonAliases'> & Partial<Pick<InputScheme, 'directionNotation'>> = CLASSIC,
) {
  const options = resolveDrillOptions({ reps: 1, delay: 0 }, resolveTrainerSettings(undefined, {}), exercise)
  const drill = createDrill({ exercise, scheme, game, options })
  const session = drill.createSession()
  const toInput = createFrameInputSource()
  for (const frame of parseFrames(`${COUNTDOWN}${frames}`)) {
    session.step(toInput(frame, DRILL_SIDES[options.side].facing))
  }
  const attempt = session.getSnapshot().attempts[0]!
  return getAttemptReview(attempt.result, { i18n: DEFAULT_I18N, drill, notation: NOTATION, directionNotation: scheme.directionNotation })
}

describe('attempt causes and feedback', () => {
  it('returns perfect with no cue on a clean execution', () => {
    const review = runExercise(QUARTER_CIRCLE_FORWARD, '2 3 6+LP 5*20')
    expect(review.cause.kind).toBe(ATTEMPT_CAUSE_KIND.PERFECT)
    expect(review.badge.title).toBe('Perfect')
    expect(review.badge.reason).toBeUndefined()
    expect(review.badge.cue).toBeUndefined()
  })

  it('names the transition for both a neutral gap and a held direction on slow motions', () => {
    for (const frames of ['2 3 5*4 6+LP 5*20', '2 3*5 6+LP 5*20']) {
      const review = runExercise(QUARTER_CIRCLE_FORWARD, frames, PLAIN_GAME)
      expect(review.cause).toMatchObject({ kind: ATTEMPT_CAUSE_KIND.SLOW_TRANSITION, from: DIRECTION_STEP.DOWN_FORWARD, to: DIRECTION_STEP.FORWARD, offsetFrames: 4 })
      expect(review.badge.reason).toBe('3 to 6 was 4 frames slow.')
      expect(review.badge.cue).toBe(SLOW_TRANSITION_CUE)
    }
  })

  it('distinguishes a slow repeated tap on a dash', () => {
    const review = runExercise(FORWARD_DASH, '6 5*4 6 5*20')
    expect(review.cause).toMatchObject({ kind: ATTEMPT_CAUSE_KIND.LATE_REPEATED_TAP, step: DIRECTION_STEP.FORWARD, offsetFrames: 3 })
    expect(review.badge.reason).toBe('The second 6 came 3 frames late.')
    expect(review.badge.cue).toBe('Tap 6 again sooner.')
  })

  it('names the leniency on an accepted skipped diagonal and early button', () => {
    const avatarScheme = { actions: ['LP', 'MP', 'LK', 'MK'], buttonAliases: { P: ['LP', 'MP'], K: ['LK', 'MK'] } }
    const earlyButtonFrames = 1
    const game = { inputReader: { ...TEST_INPUT_READER, earlyButtonFrames } }
    const run = (frames: string) => runExercise(QUARTER_CIRCLE_FORWARD, frames, game, avatarScheme)

    const skipped = run('2 6+LP 5*20')
    expect(skipped.cause).toMatchObject({ kind: ATTEMPT_CAUSE_KIND.USED_LENIENCY, leniency: LENIENCY.SKIPPED_DIAGONAL })
    expect(skipped.badge).toMatchObject({ title: 'Good', reason: 'The motion skipped a diagonal, which the game accepted.', cue: 'Include the diagonal.' })

    const earlyButton = run('2 3+LP 6 5*20')
    expect(earlyButton.cause).toMatchObject({ kind: ATTEMPT_CAUSE_KIND.USED_LENIENCY, leniency: LENIENCY.EARLY_BUTTON, direction: DIRECTION_STEP.FORWARD })
    expect(earlyButton.badge).toMatchObject({ title: 'Good', reason: 'The button came before the last direction, which the game accepted.', cue: 'Wait until 6 before pressing the button.' })
  })

  it('gives opposite causes and cues for a long first tap vs a long neutral gap', () => {
    const dashTapLimit = SF6.inputMotions!['66']!.doubleTapFrames!
    const downTapLimit = SF6.inputMotions!['22']!.doubleTapFrames!
    const longDashTap = dashTapLimit + 1
    const longDownTap = downTapLimit + 1

    const longHold = runExercise(FORWARD_DASH, `6*${longDashTap} 5 6 ${WAIT_FOR_TIMEOUT}`)
    expect(longHold.cause).toMatchObject({ kind: ATTEMPT_CAUSE_KIND.DOUBLE_TAP_HOLD_TOO_LONG, actual: longDashTap, allowed: dashTapLimit, step: DIRECTION_STEP.FORWARD })
    expect(longHold.badge.reason).toBe(`The first tap lasted ${longDashTap} frames. The game allows ${dashTapLimit}.`)
    expect(longHold.badge.cue).toBe('Release forward (6) sooner.')

    const longNeutral = runExercise(FORWARD_DASH, `6 5*${longDashTap} 6 ${WAIT_FOR_TIMEOUT}`)
    expect(longNeutral.cause).toMatchObject({ kind: ATTEMPT_CAUSE_KIND.DOUBLE_TAP_NEUTRAL_TOO_LONG, actual: longDashTap, allowed: dashTapLimit, step: DIRECTION_STEP.FORWARD })
    expect(longNeutral.badge.reason).toBe(`The neutral between taps lasted ${longDashTap} frames. The game allows ${dashTapLimit}.`)
    expect(longNeutral.badge.cue).toBe('Tap 6 again sooner.')

    const holdDown = runExercise(DOUBLE_DOWN_PUNCH, `2*${longDownTap} 5 2+LP 5*30`)
    expect(holdDown.cause).toMatchObject({ kind: ATTEMPT_CAUSE_KIND.DOUBLE_TAP_HOLD_TOO_LONG, actual: longDownTap, allowed: downTapLimit, step: DIRECTION_STEP.DOWN })
    expect(holdDown.badge.cue).toBe('Release down (2) sooner.')

    const neutralDown = runExercise(DOUBLE_DOWN_PUNCH, `2 5*${longDownTap} 2+LP 5*30`)
    expect(neutralDown.cause).toMatchObject({ kind: ATTEMPT_CAUSE_KIND.DOUBLE_TAP_NEUTRAL_TOO_LONG, actual: longDownTap, allowed: downTapLimit, step: DIRECTION_STEP.DOWN })
    expect(neutralDown.badge.cue).toBe(TAP_DOWN_SOONER_CUE)
  })

  it('gives an evidence-backed reason and cue for every imperfect driver', () => {
    const chord = runExercise({ id: 'chord', name: 'Chord', input: 'LP+LK' }, '5+LP 5+LK 5*20', PLAIN_GAME)
    expect(chord.cause.kind).toBe(ATTEMPT_CAUSE_KIND.CHORD_SPREAD)
    expect(chord.badge).toMatchObject({ reason: 'LP+LK were 1 frame apart.', cue: 'Press LP+LK together.' })

    const lateButton = runExercise(QUARTER_CIRCLE_FORWARD, '2 3 6 6+LP 5*20', PLAIN_GAME)
    expect(lateButton.cause.kind).toBe(ATTEMPT_CAUSE_KIND.BUTTON_TIMING)
    expect(lateButton.badge).toMatchObject({ reason: 'LP was 1 frame late.', cue: 'Press LP as you reach 6.' })

    const holdLong = runExercise({ id: 'charge', name: 'Charge', input: '[4]6P', chargeDurations: 45 }, '4*47 6+LP 5*20', PLAIN_GAME)
    expect(holdLong.cause.kind).toBe(ATTEMPT_CAUSE_KIND.HOLD_LENGTH)
    expect(holdLong.badge).toMatchObject({ reason: 'Hold of 4 was 2 frames longer than needed.', cue: 'Release 4 sooner.' })

    const followUp = runExercise({ id: 'chain', name: 'Chain', input: 'MP > LK', stageGaps: { min: 4, max: 12 } }, '5+MP 5-MP 5*5 5+LK 5*20', PLAIN_GAME)
    expect(followUp.cause.kind).toBe(ATTEMPT_CAUSE_KIND.FOLLOW_UP_TIMING)
    expect(followUp.badge).toMatchObject({ reason: 'The follow-up came 3 frames too late.', cue: FOLLOW_UP_SOONER_CUE })

    const earlyPress = runExercise(CHAIN_WITH_EARLY_PRESS_WINDOW, '5+MP 5-MP 5*4 5+LK 5-LK 5*4 5+LK 5*20', PLAIN_GAME)
    expect(earlyPress.cause.kind).toBe(ATTEMPT_CAUSE_KIND.IGNORED_EARLY_PRESS)
    expect(earlyPress.badge.reason).toBe(IGNORED_EARLY_PRESS_REASON)
    expect(earlyPress.badge.cue).toBe('Wait slightly before pressing LK.')
  })

  it('collapses multiple earlier tries into a count in the badge and lists them in details', () => {
    const review = runExercise(QUARTER_CIRCLE_FORWARD, '2 6 5*20 2 3 5*20 2 3 6+LP 5*20')
    expect(review.cause).toMatchObject({ kind: ATTEMPT_CAUSE_KIND.SUCCEEDED_AFTER_RETRY, failedTries: 2 })
    expect(review.badge).toMatchObject({ tone: 'success', title: 'Fair', meta: '3 frames', reason: 'It took 3 tries.' })
    expect(review.details).toHaveLength(3)
    expect(review.details[0]).toContain('Try 1:')
    expect(review.details[1]).toContain('Try 2:')
    expect(review.details[2]).toBe('Try 3 worked: 3 frames')
  })

  it('explains rule rejections with both the move that came out and the failed rule', () => {
    const gradeTooLow = runExercise({ ...QUARTER_CIRCLE_FORWARD, conditions: { minGrade: INPUT_GRADE.PERFECT } }, '2 3*3 6+LP 5*20', PLAIN_GAME)
    expect(gradeTooLow.cause).toMatchObject({ kind: ATTEMPT_CAUSE_KIND.RULE_GRADE_TOO_LOW, grade: INPUT_GRADE.GOOD })
    expect(gradeTooLow.badge.reason).toBe('236P came out as “Good”. 3 to 6 was 2 frames slow.')
    expect(gradeTooLow.badge.cue).toBe(SLOW_TRANSITION_CUE)

    const gradeAfterRetry = runExercise({ ...QUARTER_CIRCLE_FORWARD, conditions: { minGrade: INPUT_GRADE.PERFECT } }, '2 3 5*20 2 3 6+LP 5*20', PLAIN_GAME)
    expect(gradeAfterRetry.badge.meta).toBeUndefined()
    expect(gradeAfterRetry.badge.cue).toBe('On try 1: Continue with forward (6).')
    expect(gradeAfterRetry.details).toEqual(['Try 1: Continue with forward (6).', 'Try 2 worked: 3 frames'])
  })

  it('keeps non-driving ignored early presses in inspector details and clarifies multiple offsets', () => {
    const lateAfterEarly = runExercise(CHAIN_WITH_EARLY_PRESS_WINDOW, '5+MP 5-MP 5*4 5+LK 5-LK 5*8 5+LK 5*20', PLAIN_GAME)
    expect(lateAfterEarly.cause).toMatchObject({ kind: ATTEMPT_CAUSE_KIND.FOLLOW_UP_TIMING, offsetFrames: 6 })
    expect(lateAfterEarly.badge).toMatchObject({
      tone: 'warning',
      title: 'Fair',
      reason: 'The follow-up came 6 frames too late.',
      cue: FOLLOW_UP_SOONER_CUE,
    })
    expect(lateAfterEarly.details).toEqual([IGNORED_EARLY_PRESS_REASON])

    const multipleEarly = runExercise(CHAIN_WITH_EARLY_PRESS_WINDOW, '5+MP 5-MP 5*3 5+LK 5-LK 5*2 5+LK 5-LK 5*3 5+LK 5*20', PLAIN_GAME)
    expect(multipleEarly.badge.reason).toBe('The last LK worked after 2 ignored presses (last 1 frame early).')
    expect(multipleEarly.details).toEqual(['Ignored early presses (frames too early): 5, 1.'])
  })

  it('handles gradeFirstHold on double taps and rolled DP motions accurately', () => {
    const firstTapHold = runExercise({ id: 'dash', name: 'Dash', input: '66', gradeFirstHold: true }, '6*6 5 6 5*20', PLAIN_GAME)
    expect(firstTapHold.cause).toMatchObject({ kind: ATTEMPT_CAUSE_KIND.HOLD_LENGTH, input: DIRECTION_STEP.FORWARD, offsetFrames: 5 })
    expect(firstTapHold.badge).toMatchObject({
      title: 'Fair',
      reason: 'Hold of 6 was 5 frames longer than needed.',
      cue: 'Release 6 sooner.',
    })

    const rolledDp = runExercise(DRAGON_PUNCH, '6 3 2 3+LP 5*20')
    expect(rolledDp.cause.kind).toBe(ATTEMPT_CAUSE_KIND.PERFECT)

    const repeatedNonFresh = runExercise(DRAGON_PUNCH, '6 3 5 3+LP 5*20')
    expect(repeatedNonFresh.cause).toMatchObject({ kind: ATTEMPT_CAUSE_KIND.SLOW_TRANSITION, from: DIRECTION_STEP.DOWN_FORWARD, to: DIRECTION_STEP.DOWN_FORWARD, offsetFrames: 1 })
    expect(repeatedNonFresh.badge).toMatchObject({ reason: 'The motion was 1 frame slow after 3.', cue: 'Complete the motion faster.' })
  })

  it('gives accurate cues for slow 22P, non-neutral dash, direction chains, chords, releases, clashes, and retry charge cues', () => {
    const slowDownDown = runExercise(DOUBLE_DOWN_PUNCH, '2 5*21 2+LP 5*30')
    expect(slowDownDown.cause).toMatchObject({ kind: ATTEMPT_CAUSE_KIND.MOTION_STEP_TOO_SLOW, from: DIRECTION_STEP.DOWN, to: DIRECTION_STEP.DOWN })
    expect(slowDownDown.badge).toMatchObject({
      reason: 'The taps were 22 frames apart. The game allows 20.',
      cue: TAP_DOWN_SOONER_CUE,
    })

    const dashFromDown = runExercise(FORWARD_DASH, `2 6 5 6 ${WAIT_FOR_TIMEOUT}`)
    expect(dashFromDown.cause.kind).toBe(ATTEMPT_CAUSE_KIND.DOUBLE_TAP_STRAY_DIRECTION)
    expect(dashFromDown.badge.cue).toBe('Start from neutral and return to neutral between the taps.')

    const maxFollowUpGap = 10
    const directionChain = runExercise({ id: 'motions', name: 'Motions', input: '236 > 214', stageGaps: { max: maxFollowUpGap } }, `2 3 6 5*${maxFollowUpGap} 2 1 4 ${WAIT_FOR_TIMEOUT}`, PLAIN_GAME)
    expect(directionChain.cause).toMatchObject({ kind: ATTEMPT_CAUSE_KIND.FOLLOW_UP_MISSED, isDash: false })
    expect(directionChain.badge.cue).toBe(FOLLOW_UP_SOONER_CUE)

    const driveRush = runExercise(SF6.inputExercises!.find(({ id }) => id === 'drive-rush')!, '6 5 6 6+MP+MK 5*30')
    expect(driveRush.badge.cue).toBe('Press MP+MK as you reach 6.')

    const pressChordWithForward = 'Press LP+MP as you reach 6.'
    const lateEx = runExercise(OVERDRIVE_FIREBALL, '2 3 6 5 5+LP+MP 5*20')
    expect(lateEx.badge).toMatchObject({ reason: 'LP was 2 frames late.', cue: pressChordWithForward })

    const missedEx = runExercise(OVERDRIVE_FIREBALL, '2 3 6 5*10 5+LP+MP 5*20')
    expect(missedEx.badge.cue).toBe(pressChordWithForward)

    const releaseTiming = runExercise({ id: 'rel', name: 'Release', input: '236]LP[' }, '5+LP 2 3 6 6-LP 5*20', PLAIN_GAME)
    expect(releaseTiming.cause).toMatchObject({ kind: ATTEMPT_CAUSE_KIND.BUTTON_TIMING, button: 'LP', isRelease: true })
    expect(releaseTiming.badge).toMatchObject({ reason: 'LP release was 1 frame late.', cue: 'Release LP as you reach 6.' })

    const clash = runExercise(SF6.inputExercises!.find(({ id }) => id === 'qcf-p')!, '2 3 6+LP+MP 5*20')
    expect(clash.cause).toMatchObject({ kind: ATTEMPT_CAUSE_KIND.MOVE_PRIORITY_CLASH, hasExtraButtons: true })
    expect(clash.badge.cue).toBe('Press only the buttons for 236P.')

    const chargeRetry = runExercise(SF6.inputExercises!.find(({ id }) => id === 'charge-back-p')!, '4*20 6 5*20 4*45 6+LP 5*20')
    expect(chargeRetry.badge.cue).toBe('On try 1: Hold back (4) for at least 45 frames.')
  })
})
