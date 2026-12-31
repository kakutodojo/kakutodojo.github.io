import { describe, expect, it } from 'vitest'
import { BUTTON_EDGE, INPUT_EDGE_KIND } from '@/engine'
import { DIRECTION_STEP } from '@/engine/implementations/2d/directions'
import { SEQUENCE_CHECK } from '@/engine/implementations/2d/sequence/checks'
import { ATTEMPT_END_REASON } from '@/engine/implementations/game-modes/input-exercise'
import { DEFAULT_COUNTDOWN_FRAMES } from '@/engine/implementations/game-modes/input-exercise-goal'
import type { InputExercise, InputScheme } from '@/features/training/types'
import { ATTEMPT_CAUSE_KIND, getAttemptCause, getMissCause, MISS_SUBJECT } from './attempt-cause'
import { FEEDBACK_TONE, getAttemptReview } from './drill-feedback'
import { resolveDrillOptions } from './drill-options'
import type { DrillGame } from './drill-session'
import { resolveTrainerSettings } from './trainer-settings'
import { COUNTDOWN, ONE_FRAME_BEFORE_GO, startTestDrill, WAIT_FOR_GRADING, WAIT_FOR_TIMEOUT } from '@tests/drill'
import { getPracticeGame, SF6_GAME_ID, TEST_INPUT_READER } from '@tests/games'

const SF6 = getPracticeGame(SF6_GAME_ID)
const PLAIN_GAME: DrillGame = { inputReader: TEST_INPUT_READER }
const CLASSIC = SF6.inputSchemes!.find(({ id }) => id === 'classic')!
const QUARTER_CIRCLE_FORWARD = { id: 'qcf', name: 'QCF', input: '236P' } satisfies InputExercise
const THROW_AFTER_MOTION = { id: 'qcf-throw', name: 'QCF Throw', input: '236LP+LK' } satisfies InputExercise
const MIXED_EDGE_MOTION = { id: 'mixed', name: 'Mixed', input: '236]LP[+MP' } satisfies InputExercise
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
const DRIVE_RUSH = SF6.inputExercises!.find(({ id }) => id === 'drive-rush')!
const SLOW_TRANSITION_CUE = 'Move from 3 to 6 sooner.'
const TAP_DOWN_SOONER_CUE = 'Tap 2 again sooner.'
const FOLLOW_UP_SOONER_CUE = 'Press the follow-up sooner.'
const IGNORED_EARLY_PRESS_REASON = 'The second LK worked. The first came 4 frames too early and was ignored.'

const CONTINUE_FORWARD_CUE = 'Continue with forward (6).'
const TAP_DOWN_AGAIN_CUE = 'Tap down (2) again.'
const THROW_WITH_FORWARD_CUE = 'Press LP+LK as you reach 6.'
const RELEASE_AND_PRESS_WITH_FORWARD_CUE = 'Release LP and press MP as you reach 6.'
const LIGHT_PUNCH_BEFORE_FORWARD_REASON = 'LP came before forward (6).'

function playExercise(
  exercise: InputExercise,
  frames: string,
  game: DrillGame = SF6,
  scheme: Pick<InputScheme, 'actions' | 'buttonAliases'> & Partial<Pick<InputScheme, 'directionNotation'>> = CLASSIC,
  countdown = COUNTDOWN,
) {
  const options = resolveDrillOptions({ reps: 1, delay: 0 }, resolveTrainerSettings(undefined, {}), exercise)
  const { run, context } = startTestDrill({ exercise, scheme, game, options, directionNotation: scheme.directionNotation })
  const [attempt] = run(`${countdown} ${frames}`).attempts
  return { result: attempt!.result, context }
}

function runExercise(...options: Parameters<typeof playExercise>) {
  const { result, context } = playExercise(...options)
  return getAttemptReview(result, context)
}

describe('attempt causes and feedback', () => {
  it('returns perfect with no cue on a clean execution', () => {
    const review = runExercise(QUARTER_CIRCLE_FORWARD, '2 3 6+LP 5*20')
    expect(review.cause.kind).toBe(ATTEMPT_CAUSE_KIND.PERFECT)
    expect(review.badge.title).toBe('Perfect')
    expect(review.badge.reason).toBe('Frame-perfect! Are you sure you’re not a robot?')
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

  it('names a skipped direction', () => {
    const skippedDiagonal = runExercise(QUARTER_CIRCLE_FORWARD, '2 6+LP 5*20')
    expect(skippedDiagonal.cause).toMatchObject({ kind: ATTEMPT_CAUSE_KIND.MISSING_DIRECTION, step: DIRECTION_STEP.DOWN_FORWARD })
    expect(skippedDiagonal.badge).toMatchObject({ reason: 'The motion was missing down-forward (3).', cue: 'Include down-forward (3).' })

    const skippedCardinal = runExercise({ id: 'dp', name: 'DP', input: '623P' }, '6 3+LP 5*20', PLAIN_GAME)
    expect(skippedCardinal.cause).toMatchObject({ kind: ATTEMPT_CAUSE_KIND.MISSING_DIRECTION, step: DIRECTION_STEP.DOWN })
    expect(skippedCardinal.badge).toMatchObject({ reason: 'The motion was missing down (2).', cue: 'Include down (2).' })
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

    const holdLong = runExercise({ id: 'hold', name: 'Hold', input: '236[LP]', holdDurations: 4 }, `2 3 6+LP 6*5 6-LP ${WAIT_FOR_GRADING}`, PLAIN_GAME)
    expect(holdLong.cause.kind).toBe(ATTEMPT_CAUSE_KIND.HOLD_LENGTH)
    expect(holdLong.badge).toMatchObject({ reason: 'Hold of LP was 2 frames longer than needed.', cue: 'Release LP sooner.' })

    const longCharge = runExercise({ id: 'charge', name: 'Charge', input: '[4]6P', chargeDurations: 45 }, `4*60 6+LP ${WAIT_FOR_GRADING}`, PLAIN_GAME)
    expect(longCharge.cause.kind).toBe(ATTEMPT_CAUSE_KIND.PERFECT)
    expect(longCharge.badge.reason).toBeUndefined()

    const followUp = runExercise({ id: 'chain', name: 'Chain', input: 'MP > LK', stageGaps: { min: 4, max: 12 } }, '5+MP 5-MP 5*5 5+LK 5*20', PLAIN_GAME)
    expect(followUp.cause.kind).toBe(ATTEMPT_CAUSE_KIND.FOLLOW_UP_TIMING)
    expect(followUp.badge).toMatchObject({ reason: 'The follow-up came 3 frames too late.', cue: FOLLOW_UP_SOONER_CUE })

    const earlyPress = runExercise(CHAIN_WITH_EARLY_PRESS_WINDOW, '5+MP 5-MP 5*4 5+LK 5-LK 5*4 5+LK 5*20', PLAIN_GAME)
    expect(earlyPress.cause.kind).toBe(ATTEMPT_CAUSE_KIND.IGNORED_EARLY_PRESS)
    expect(earlyPress.badge.reason).toBe(IGNORED_EARLY_PRESS_REASON)
    expect(earlyPress.badge.cue).toBe('Wait slightly before pressing LK.')
  })

  it('names the measured inputs in the reason and every needed button in the cue', () => {
    const requiredChargeFrames = 30
    const shortFirstHold = runExercise({ id: 'holds', name: 'Holds', input: '[4]6[LP]', chargeDurations: requiredChargeFrames, holdDurations: 10 }, `4*3 6+LP 5*11 5-LP ${WAIT_FOR_TIMEOUT}`, PLAIN_GAME)
    expect(shortFirstHold.cause).toMatchObject({ kind: ATTEMPT_CAUSE_KIND.HOLD_DURATION_MISSED, actual: 3, allowed: requiredChargeFrames, input: DIRECTION_STEP.BACK })
    expect(shortFirstHold.badge.cue).toBe('Hold 4 longer.')

    const lateSplitChord = runExercise(THROW_AFTER_MOTION, '2 3 6 5*10 5+LP 5+LK 5*20')
    expect(lateSplitChord.cause).toMatchObject({ kind: ATTEMPT_CAUSE_KIND.BUTTON_TOO_LATE, actual: 11, allowed: 9, buttons: ['LP'], direction: DIRECTION_STEP.FORWARD })
    expect(lateSplitChord.badge).toMatchObject({ reason: 'LP came 2 frames too late for 236LP+LK.', cue: THROW_WITH_FORWARD_CUE })

    const earlySplitChord = runExercise({ id: 'early', name: 'Early', input: '236[LP+MP]', holdDurations: 4 }, `2 3+LP 6+MP 6*8 6-LP-MP ${WAIT_FOR_TIMEOUT}`, PLAIN_GAME)
    expect(earlySplitChord.cause).toMatchObject({ kind: ATTEMPT_CAUSE_KIND.BUTTON_TOO_EARLY, buttons: ['LP'] })
    expect(earlySplitChord.badge).toMatchObject({ reason: 'LP came 1 frame too early for 236[LP+MP].', cue: 'Press LP+MP as you reach 6.' })

    const lateAnyTwoPunches = runExercise({ id: 'any-two', name: 'Any Two', input: '236]PP[' }, `5+LP+MP 2 3 6 5*4 5-LP 5-MP ${WAIT_FOR_TIMEOUT}`, PLAIN_GAME)
    expect(lateAnyTwoPunches.cause).toMatchObject({ kind: ATTEMPT_CAUSE_KIND.BUTTON_TOO_LATE, buttons: ['LP'] })
    expect(lateAnyTwoPunches.badge.cue).toBe('Release PP as you reach 6.')

    const lateMixedRelease = runExercise(MIXED_EDGE_MOTION, `5+LP 2 3 6 5*4 5-LP 5+MP ${WAIT_FOR_TIMEOUT}`, PLAIN_GAME)
    expect(lateMixedRelease.cause).toMatchObject({ kind: ATTEMPT_CAUSE_KIND.BUTTON_TOO_LATE, buttons: ['LP'] })
    expect(lateMixedRelease.badge).toMatchObject({ reason: 'LP came 2 frames too late for 236MP+]LP[.', cue: 'Release LP as you reach 6.' })

    const lateReleaseAndPress = runExercise(MIXED_EDGE_MOTION, `5+LP 2 3 6 5*4 5-LP+MP ${WAIT_FOR_TIMEOUT}`, PLAIN_GAME)
    expect(lateReleaseAndPress.badge).toMatchObject({ reason: 'MP and LP came 2 frames too late for 236MP+]LP[.', cue: RELEASE_AND_PRESS_WITH_FORWARD_CUE })

    const lateRelease = runExercise({ id: 'release', name: 'Release', input: '236]LP+MP[' }, `5+LP+MP 2 3 6 5*4 5-LP 5-MP ${WAIT_FOR_TIMEOUT}`, PLAIN_GAME)
    expect(lateRelease.cause).toMatchObject({ kind: ATTEMPT_CAUSE_KIND.BUTTON_TOO_LATE, buttons: ['LP'], direction: DIRECTION_STEP.FORWARD })
    expect(lateRelease.badge.cue).toBe('Release LP+MP as you reach 6.')

    const lateCancelSecondButton = runExercise(DRIVE_RUSH, '6 5 6+MP 6+MK 5*30')
    expect(lateCancelSecondButton.cause).toMatchObject({ kind: ATTEMPT_CAUSE_KIND.BUTTON_TOO_LATE, buttons: ['MK'], direction: DIRECTION_STEP.FORWARD })
    expect(lateCancelSecondButton.badge.cue).toBe('Press MP+MK as you reach 6.')

    const wideChord = runExercise({ id: 'chord', name: 'Chord', input: '[LP+MP+HP]', holdDurations: 2 }, `5+LP 5+MP 5*3 5+HP 5*5 5-LP-MP-HP ${WAIT_FOR_TIMEOUT}`, PLAIN_GAME)
    expect(wideChord.cause).toMatchObject({ kind: ATTEMPT_CAUSE_KIND.CHORD_TOO_WIDE, actual: 5, allowed: 2, buttons: ['LP', 'HP'] })
    expect(wideChord.badge).toMatchObject({ reason: 'LP and HP came 5 frames apart. The game allows 2.', cue: 'Press PPP together.' })

    const wideRelease = runExercise({ id: 'release', name: 'Release', input: ']LP+MP[' }, `5+LP+MP 5 5-LP 5*4 5-MP ${WAIT_FOR_TIMEOUT}`, PLAIN_GAME)
    expect(wideRelease.badge).toMatchObject({ reason: 'LP and MP came 5 frames apart. The game allows 2.', cue: 'Enter ]LP+MP[ at the same time.' })

    const lateFullChord = runExercise({ id: 'full', name: 'Full', input: '236LP+MP+HP' }, `2 3 6 5*8 5+LP+MP+HP ${WAIT_FOR_TIMEOUT}`, PLAIN_GAME)
    expect(lateFullChord.badge.cue, 'same name when every button was pressed').toBe('Press PPP as you reach 6.')
  })

  it('finds the cause of every failed check that has no measured inputs', () => {
    const { context: { drill } } = playExercise(QUARTER_CIRCLE_FORWARD, '2 3 6+LP 5*20')
    for (const check of Object.values(SEQUENCE_CHECK)) {
      const miss = { check, stage: 0, tick: 1, actual: 5, allowed: 3 }
      expect(getMissCause(miss, { drill, subject: MISS_SUBJECT.BUTTON }), check).toHaveProperty('kind')
    }
  })

  it.each([
    ['the late button', QUARTER_CIRCLE_FORWARD, '2 3 6 5*10 5+LP 5*20', 14, 14],
    ['every release of a wide chord', { id: 'release', name: 'Release', input: ']LP+MP[' }, `5+LP+MP 5 5-LP 5*4 5-MP ${WAIT_FOR_TIMEOUT}`, 3, 8],
    ['the presses of a wide held chord, not their release', { id: 'chord', name: 'Chord', input: '[LP+MP+HP]', holdDurations: 2 }, `5+LP 5+MP 5*3 5+HP 5*5 5-LP-MP-HP ${WAIT_FOR_TIMEOUT}`, 1, 6],
    ['the late press of a held button', { id: 'hold', name: 'Hold', input: '236[LP]', holdDurations: 4 }, `2 3 6 5*8 5+LP 5*6 5-LP ${WAIT_FOR_TIMEOUT}`, 12, 12],
    ['the late press of a held follow-up', { id: 'gap', name: 'Gap', input: 'LP > [HP]', holdDurations: 4, stageGaps: { max: 6 } }, `5+LP 5-LP 5*9 5+HP 5*6 5-HP ${WAIT_FOR_TIMEOUT}`, 12, 12],
    ['the whole short hold', { id: 'hold', name: 'Hold', input: '236[LP]', holdDurations: 10 }, `2 3 6+LP 5*4 5-LP ${WAIT_FOR_TIMEOUT}`, 3, 7],
    ['the whole short charge', { id: 'charge', name: 'Charge', input: '[4]6P', chargeDurations: 45 }, `4*20 6+LP 5*20 ${WAIT_FOR_TIMEOUT}`, 1, 20],
    ['the last input before a missing one', QUARTER_CIRCLE_FORWARD, `2 3 ${WAIT_FOR_TIMEOUT}`, 2, 2],
    ['the press before the last direction, not the timeout', { id: 'hold', name: 'Hold', input: '236[LP]', holdDurations: 4 }, `2 3+LP 3*8 3-LP ${WAIT_FOR_TIMEOUT}`, 2, 2],
    ['the slow step of a completed motion', QUARTER_CIRCLE_FORWARD, '2 3*5 6+LP 5*20', 7, 7],
  ])('records %s as evidence', (_, exercise, frames, start, end) => {
    const { evidence } = runExercise(exercise, frames, PLAIN_GAME).cause
    expect(evidence).toEqual({ startTick: DEFAULT_COUNTDOWN_FRAMES + start, endTick: DEFAULT_COUNTDOWN_FRAMES + end })
  })

  it.each([
    ['the slow step of a direction that the motion repeats', 'double-qcf-p', '2 3*5 6 2 3 6+LP 5*20', 7, 7],
    ['the whole first tap that was held too long', 'dash', `6*14 5 6 ${WAIT_FOR_TIMEOUT}`, 1, 14],
    ['the second tap after a long neutral', 'dash', `6 5*14 6 ${WAIT_FOR_TIMEOUT}`, 16, 16],
    ['a stray direction between the taps', 'dash', `6 3 5 6 ${WAIT_FOR_TIMEOUT}`, 2, 2],
    ['a stray direction before the first tap', 'dash', `2 6 5 6 ${WAIT_FOR_TIMEOUT}`, 1, 1],
    ['the short charge of the first try', 'charge-back-p', '4*20 6 5*12 4*46 6+LP 5*20', 1, 20],
  ])('marks %s', (_, exerciseId, frames, start, end) => {
    const { evidence } = runExercise(SF6.inputExercises!.find(({ id }) => id === exerciseId)!, frames).cause
    expect(evidence).toEqual({ startTick: DEFAULT_COUNTDOWN_FRAMES + start, endTick: DEFAULT_COUNTDOWN_FRAMES + end })
  })

  it('says that a held button or a part of a chord came before the last direction', () => {
    const earlyPunch = runExercise(OVERDRIVE_FIREBALL, '2 3+LP 6 5*20')
    expect(earlyPunch.cause).toMatchObject({ kind: ATTEMPT_CAUSE_KIND.BUTTON_BEFORE_DIRECTION, buttons: ['LP'], step: DIRECTION_STEP.FORWARD })
    expect(earlyPunch.badge).toMatchObject({ title: 'You got LP', reason: LIGHT_PUNCH_BEFORE_FORWARD_REASON, cue: 'Press PP as you reach 6.' })

    expect(runExercise(THROW_AFTER_MOTION, '2 3+LP 6 5*20').badge).toMatchObject({ reason: LIGHT_PUNCH_BEFORE_FORWARD_REASON, cue: THROW_WITH_FORWARD_CUE })
    expect(runExercise(THROW_AFTER_MOTION, '2 3+LP+LK 6 5*20').badge).toMatchObject({ reason: 'LP+LK came before forward (6).', cue: THROW_WITH_FORWARD_CUE })
    expect(runExercise(THROW_AFTER_MOTION, '2+LP 3 6 5*20').badge.cue, 'more than the last direction is missing').toBe('Continue with down-forward (3).')
    expect(runExercise(THROW_AFTER_MOTION, '2 3+HP 6 5*20').badge.cue, 'not a button of the chord').toBe(CONTINUE_FORWARD_CUE)

    const heldTooEarly = runExercise({ id: 'hold', name: 'Hold', input: '236[LP]', holdDurations: 4 }, `2 3+LP 3*8 3-LP ${WAIT_FOR_TIMEOUT}`, PLAIN_GAME)
    expect(heldTooEarly.badge).toMatchObject({ reason: LIGHT_PUNCH_BEFORE_FORWARD_REASON, cue: 'Press LP as you reach 6.' })

    const releaseAndPress = runExercise(MIXED_EDGE_MOTION, `5+LP 2 3+MP 6 6-LP ${WAIT_FOR_TIMEOUT}`, PLAIN_GAME)
    expect(releaseAndPress.badge).toMatchObject({ reason: 'MP came before forward (6).', cue: 'Press MP as you reach 6.' })

    const releaseWithPress = runExercise(MIXED_EDGE_MOTION, `5+LP 2 3-LP+MP 6 ${WAIT_FOR_TIMEOUT}`, PLAIN_GAME)
    expect(releaseWithPress.badge.cue).toBe(RELEASE_AND_PRESS_WITH_FORWARD_CUE)
  })

  it('prefers a direction that was too short to see over the button that followed it', () => {
    const { result, context } = playExercise(OVERDRIVE_FIREBALL, '2 3 5+LP 5*20')
    const unseenInputs = [{ input: DIRECTION_STEP.FORWARD, inputKind: INPUT_EDGE_KIND.CONTROL, tick: 1, durationMs: 8 }]
    expect(getAttemptReview({ ...result, report: { ...result.report!, unseenInputs } }, context).badge).toMatchObject({
      reason: 'You held 6 for only 8 ms, so the game missed it.',
      cue: 'Hold 6 longer.',
    })
  })

  it('keeps the direction cue when the matching unseen input was a release', () => {
    const { result, context } = playExercise(QUARTER_CIRCLE_FORWARD, `2 3 ${WAIT_FOR_TIMEOUT}`, PLAIN_GAME)
    const releaseDurationMs = 1
    const unseenInputs = [{ input: DIRECTION_STEP.FORWARD, inputKind: INPUT_EDGE_KIND.CONTROL, change: BUTTON_EDGE.RELEASE, tick: result.tick - 1, durationMs: releaseDurationMs }]
    const review = getAttemptReview({ ...result, report: { ...result.report!, unseenInputs } }, context)
    expect(review.cause).toMatchObject({ kind: ATTEMPT_CAUSE_KIND.MISSING_DIRECTION, step: DIRECTION_STEP.FORWARD })
    expect(review.badge.cue).toBe(CONTINUE_FORWARD_CUE)
  })

  it('asks for the whole chord when the motion was incomplete', () => {
    const rotation = { ...SF6.inputExercises!.find(({ id }) => id === 'rotation-p')!, id: 'rotation-pp', input: '6248PP' }
    expect(runExercise(rotation, '6 3 2 1+LP 5*20').badge.cue).toBe('Complete the 6248 motion before pressing PP.')
  })

  it('does not blame a press of an earlier stage', () => {
    const chainInto = (goal: string, move: string, frames: string) => (
      runExercise({ id: 'chain', name: 'Chain', input: goal }, frames, { ...PLAIN_GAME, inputMoves: [{ input: move }] }).badge
    )
    expect(chainInto('MP > 236LP+MP', 'MP > HK', '5+MP 5-MP 2 3+HK 6 5*20')).toMatchObject({ title: 'You got MP > HK', cue: CONTINUE_FORWARD_CUE })
    expect(chainInto('LP > 236LP+LK', 'LP > 23MP', '5+LP 5-LP 2 3+MP 6 5*20')).toMatchObject({ title: 'You got LP > 23MP', cue: CONTINUE_FORWARD_CUE })
  })

  it.each([
    ['22PP', DOUBLE_DOWN_PUNCH, '2+LP 5 2 5*20', '5 2+LP 5*20', '2', TAP_DOWN_AGAIN_CUE],
    ['22P', DOUBLE_DOWN_PUNCH, '2+LP 5 2 5*20', '5 2+LP 5*20', '2', TAP_DOWN_AGAIN_CUE],
    ['66PP', { id: 'dash-pp', name: 'Dash PP' }, '6+LP 5 6 5*20', '5 6+LP 5*20', '6', 'Tap forward (6) again.'],
  ])('asks for the second tap of %s, or to wait when the first came before “Go!”', (input, exercise, oneTap, afterGo, firstTap, tapAgainCue) => {
    const doubleTap = { ...exercise, input }
    expect(runExercise(doubleTap, oneTap).badge.cue).toBe(tapAgainCue)
    const { result, context } = playExercise(doubleTap, afterGo, SF6, CLASSIC, `${ONE_FRAME_BEFORE_GO} ${firstTap}`)
    const review = getAttemptReview(result, context)
    expect(review.badge.cue).toBe('Wait for “Go!” before starting.')
    expect(review.details).toEqual([tapAgainCue])
  })

  it('counts a custom button trigger as a press', () => {
    const { result, context } = playExercise(QUARTER_CIRCLE_FORWARD, `2 3 ${WAIT_FOR_TIMEOUT}`, PLAIN_GAME)
    const goal = { stages: [{ buttons: [{ groups: [['LP']], trigger: 'custom' }] }] }
    const unseenInputs = [{ input: 'LP', inputKind: INPUT_EDGE_KIND.BUTTON, change: BUTTON_EDGE.PRESS, tick: 1, durationMs: 5 }]
    const failed = { ...result, reason: ATTEMPT_END_REASON.INCOMPLETE, report: { ...result.report!, unseenInputs } }
    expect(getAttemptCause(failed, { ...context.drill, goal })).toMatchObject({ kind: ATTEMPT_CAUSE_KIND.INPUT_TOO_SHORT, unseen: { input: 'LP' } })
  })

  it('collapses multiple earlier tries into a count in the badge and lists them in details', () => {
    const review = runExercise(QUARTER_CIRCLE_FORWARD, '2 6 5*20 2 3 5*20 2 3 6+LP 5*20')
    expect(review.cause).toMatchObject({ kind: ATTEMPT_CAUSE_KIND.SUCCEEDED_AFTER_RETRY, failedTries: 2 })
    expect(review.badge).toMatchObject({ tone: FEEDBACK_TONE.WARNING, title: 'Fair', meta: '3 frames', reason: 'It took 3 tries.' })
    expect(review.details).toHaveLength(3)
    expect(review.details[0]).toContain('Try 1:')
    expect(review.details[1]).toContain('Try 2:')
    expect(review.details[2]).toBe('Try 3 worked: 3 frames')
  })

  it('explains rule rejections with both the move that came out and the failed rule', () => {
    const strictFireball = { ...QUARTER_CIRCLE_FORWARD, conditions: { minScore: 90 } }
    const scoreTooLow = runExercise(strictFireball, `2 3*3 6+LP ${WAIT_FOR_GRADING}`, PLAIN_GAME)
    expect(scoreTooLow.cause).toMatchObject({ kind: ATTEMPT_CAUSE_KIND.RULE_SCORE_TOO_LOW, score: 83 })
    expect(scoreTooLow.badge).toMatchObject({ title: 'Below the minimum score', reason: '236P scored 83. 3 to 6 was 2 frames slow.' })
    expect(scoreTooLow.badge.cue).toBe(SLOW_TRANSITION_CUE)

    const scoreAfterRetry = runExercise(strictFireball, `2 3 5*20 2 3 6+LP ${WAIT_FOR_GRADING}`, PLAIN_GAME)
    expect(scoreAfterRetry.badge.reason).toBe('236P scored 80. It took 2 tries.')
    expect(scoreAfterRetry.badge.meta).toBeUndefined()
    expect(scoreAfterRetry.badge.cue).toBe('On try 1: Continue with forward (6).')
    expect(scoreAfterRetry.details).toEqual(['Try 1: Continue with forward (6).', 'Try 2 worked: 3 frames'])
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

  it('grades rolled DP motions', () => {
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

    const driveRush = runExercise(DRIVE_RUSH, '6 5 6 6+MP+MK 5*30')
    expect(driveRush.badge.cue).toBe('Press MP+MK as you reach 6.')

    const pressChordWithForward = 'Press LP+MP as you reach 6.'
    const lateEx = runExercise(OVERDRIVE_FIREBALL, '2 3 6 5 5+LP+MP 5*20')
    expect(lateEx.badge).toMatchObject({ reason: 'LP was 2 frames late.', cue: pressChordWithForward })

    const missedEx = runExercise(OVERDRIVE_FIREBALL, '2 3 6 5*10 5+LP+MP 5*20')
    expect(missedEx.badge.cue, 'any two punches count').toBe('Press PP as you reach 6.')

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
