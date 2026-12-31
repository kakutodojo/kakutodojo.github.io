import { describe, expect, it } from 'vitest'
import { DEFAULT_COUNTDOWN_FRAMES } from '@/engine/implementations/game-modes/input-exercise-goal'
import { INPUT_GRADE } from '@/engine/observers/graders'
import type { InputExercise } from '@/features/training/types'
import { COUNTDOWN, startTestDrill, WAIT_FOR_GRADING } from '@tests/drill'
import { getPracticeGame, SF6_GAME_ID, TEST_INPUT_READER } from '@tests/games'
import { ATTEMPT_CAUSE_KIND } from './attempt-cause'
import { getCloseCalls } from './close-calls'
import { FEEDBACK_TONE, getAttemptFeedback, getAttemptReview } from './drill-feedback'
import { resolveDrillOptions, type DrillSearch } from './drill-options'
import type { DrillGame } from './drill-session'
import { resolveTrainerSettings } from './trainer-settings'

const LAST_FIREBALL_BUTTON_TICK = DEFAULT_COUNTDOWN_FRAMES + 12
const SF6 = getPracticeGame(SF6_GAME_ID)
const CLASSIC = SF6.inputSchemes!.find(({ id }) => id === 'classic')!
const PLAIN_GAME: DrillGame = { inputReader: TEST_INPUT_READER }
const FIREBALL = SF6.inputExercises!.find(({ id }) => id === 'qcf-p')!
const OVERDRIVE_FIREBALL = SF6.inputExercises!.find(({ id }) => id === 'qcf-pp')!
const CHARGE_BACK = SF6.inputExercises!.find(({ id }) => id === 'charge-back-p')!
const CHARGE_DOWN = SF6.inputExercises!.find(({ id }) => id === 'charge-down-k')!
const FORWARD_DASH = SF6.inputExercises!.find(({ id }) => id === 'dash')!
const ROTATION = SF6.inputExercises!.find(({ id }) => id === 'rotation-p')!
const DOUBLE_ROTATION = SF6.inputExercises!.find(({ id }) => id === 'double-rotation-p')!
const DRIVE_RUSH = SF6.inputExercises!.find(({ id }) => id === 'drive-rush')!

function play(exercise: InputExercise, frames: string, game: DrillGame = SF6, search: DrillSearch = {}) {
  const options = resolveDrillOptions({ reps: 1, delay: 0, ...search }, resolveTrainerSettings(undefined, {}), exercise)
  const { run, context } = startTestDrill({ exercise, scheme: CLASSIC, game, options, directionNotation: CLASSIC.directionNotation })
  const [attempt] = run(`${COUNTDOWN} ${frames} ${WAIT_FOR_GRADING}`).attempts
  const result = attempt!.result
  return {
    result,
    closeCalls: getCloseCalls(result, context.drill),
    review: getAttemptReview(result, context),
    feedback: getAttemptFeedback(result, context),
  }
}

describe('close calls', () => {
  it('flags a button on the last frame that counts without changing the grade', () => {
    const onEdge = play(FIREBALL, '2 3 6 5*8 5+LP')
    expect(onEdge.result.success).toBe(true)
    expect(onEdge.result.report?.grade).toBe(INPUT_GRADE.SLOPPY)
    expect(onEdge.closeCalls).toMatchObject([{ cause: { kind: ATTEMPT_CAUSE_KIND.BUTTON_TOO_LATE, buttons: ['LP'] } }])
    expect(onEdge.review.badge).toMatchObject({
      tone: FEEDBACK_TONE.WARNING,
      title: 'Sloppy',
      reason: 'LP came on the last frame that counts.',
      cue: 'Press LP as you reach 6.',
    })
    expect(onEdge.feedback).toEqual(onEdge.review.badge)
    expect(onEdge.review.details).toEqual([])
    expect(onEdge.review.evidenceCause.evidence).toEqual({ startTick: LAST_FIREBALL_BUTTON_TICK, endTick: LAST_FIREBALL_BUTTON_TICK })

    const withMargin = play(FIREBALL, '2 3 6 5*2 5+LP')
    expect(withMargin.closeCalls).toEqual([])
    expect(withMargin.review.badge).toMatchObject({
      tone: FEEDBACK_TONE.SUCCESS,
      title: 'Good',
      reason: 'LP was 3 frames late.',
    })
  })

  it('flags a button release on the last frame that counts', () => {
    const release = play({ id: 'rel', name: 'Release', input: '236]LP[' }, '5+LP 2 3 6 5*2 5-LP', PLAIN_GAME)
    expect(release.review.badge).toMatchObject({
      tone: FEEDBACK_TONE.WARNING,
      reason: 'LP release came on the last frame that counts.',
      cue: 'Release LP as you reach 6.',
    })
  })

  it('handles chord-window close calls both alone and alongside another flaw', () => {
    const splitThrow = play({ id: 'throw', name: 'Throw', input: 'LP+LK' }, '5+LP 5+LK')
    expect(splitThrow.review.badge).toMatchObject({
      tone: FEEDBACK_TONE.SUCCESS,
      title: 'Near-perfect',
      reason: 'LP and LK came 1 frame apart, the limit.',
      cue: 'Press LP+LK together.',
    })
    expect(splitThrow.review.details).toEqual([])

    const splitChord = play(OVERDRIVE_FIREBALL, '2 3 6+LP 6+MP')
    expect(splitChord.review.badge).toMatchObject({
      tone: FEEDBACK_TONE.SUCCESS,
      title: 'Near-perfect',
      reason: 'LP and MP came 1 frame apart, the limit.',
      cue: 'Press LP+MP as you reach 6.',
    })
    expect(splitChord.review.details).toEqual([])

    const slowWithSplitChord = play(OVERDRIVE_FIREBALL, '2 3*6 6+LP 6+MP')
    expect(slowWithSplitChord.review.badge).toMatchObject({
      tone: FEEDBACK_TONE.WARNING,
      title: 'Fair',
      reason: '3 to 6 was 5 frames slow.',
      cue: 'Move from 3 to 6 sooner.',
    })
    expect(slowWithSplitChord.review.details).toEqual(['LP and MP came 1 frame apart, the limit.'])

    const lateSplitChord = play(OVERDRIVE_FIREBALL, '2 3 6 5*8 5+LP 5+MP')
    expect(lateSplitChord.review.badge).toMatchObject({
      tone: FEEDBACK_TONE.WARNING,
      reason: 'LP came on the last frame that counts.',
      cue: 'Press LP+MP as you reach 6.',
    })
    expect(lateSplitChord.review.details).toEqual(['LP and MP came 1 frame apart, the limit.'])
    expect(lateSplitChord.review.evidenceCause.evidence).toEqual({ startTick: LAST_FIREBALL_BUTTON_TICK, endTick: LAST_FIREBALL_BUTTON_TICK })
  })

  it('handles charge-to-button close calls and avoids duplicating overlapping button-window close calls', () => {
    const afterCharge = play(CHARGE_BACK, '4*45 5*3 6 5*5 5+LP')
    expect(afterCharge.review.badge).toMatchObject({
      tone: FEEDBACK_TONE.WARNING,
      reason: 'LP came on the last frame that counts after the charge.',
      cue: 'Press LP as you reach 6.',
    })
    expect(afterCharge.review.details).toEqual([])

    const bothDeadlines = play(CHARGE_BACK, '4*45 6 5*8 5+LP')
    expect(bothDeadlines.closeCalls).toHaveLength(1)
    expect(bothDeadlines.review.badge).toMatchObject({
      tone: FEEDBACK_TONE.WARNING,
      reason: 'LP came on the last frame that counts.',
    })
    expect(bothDeadlines.review.details).toEqual([])

    const flashKick = play(CHARGE_DOWN, '2*45 8 5*3 5+LK')
    expect(flashKick.review.badge).toMatchObject({
      tone: FEEDBACK_TONE.WARNING,
      reason: 'LK came on the last frame that counts.',
      cue: 'Press LK as you reach 8.',
    })
  })

  it('flags double-tap hold and neutral limits even when the grade is perfect', () => {
    const longTap = play(FORWARD_DASH, '6*8 5 6')
    expect(longTap.result.report?.grade).toBe(INPUT_GRADE.PERFECT)
    expect(longTap.review.badge).toMatchObject({
      tone: FEEDBACK_TONE.WARNING,
      title: 'Perfect',
      reason: 'The first tap lasted 8 frames, the limit.',
      cue: 'Release forward (6) sooner.',
    })
    expect(longTap.review.evidenceCause.evidence).toEqual({ startTick: DEFAULT_COUNTDOWN_FRAMES + 1, endTick: DEFAULT_COUNTDOWN_FRAMES + 8 })

    const longNeutral = play(FORWARD_DASH, '6 5*8 6')
    expect(longNeutral.review.badge).toMatchObject({
      tone: FEEDBACK_TONE.WARNING,
      reason: 'The neutral between taps lasted 8 frames, the limit.',
      cue: 'Tap 6 again sooner.',
    })
  })

  it('warns about a split chord only when the window has room for a cleaner one', () => {
    const wideWindow = { inputReader: { ...TEST_INPUT_READER, simultaneousButtonWindow: 2 } }
    const split = play({ id: 'throw', name: 'Throw', input: 'LP+LK' }, '5+LP 5 5+LK', wideWindow)
    expect(split.review.badge).toMatchObject({ tone: FEEDBACK_TONE.WARNING, reason: 'LP and LK came 2 frames apart, the limit.' })
  })

  it('flags a turn only when one more frame would break it', () => {
    expect(play(ROTATION, '6 3 2 1 4*15 7 8+LP').closeCalls).toEqual([])
    expect(play(ROTATION, '6 3 2 1 4*16 7 8+LP').closeCalls).toMatchObject([{ cause: { kind: ATTEMPT_CAUSE_KIND.TURN_TOO_SLOW, actual: 20, allowed: 20 } }])
    expect(play(ROTATION, '6 3 2 1 4*17 7 8+LP').result.success).toBe(false)
    expect(play(DOUBLE_ROTATION, '6 3 2 1 4 7 8 9 6 3 2 1 4 7*13 8+LP').closeCalls).toEqual([])
  })

  it('ignores an earlier turn that ended too long before the button', () => {
    expect(play(ROTATION, '6 2 4 8*18 6 5*2 5+LP').closeCalls).toMatchObject([{ cause: { kind: ATTEMPT_CAUSE_KIND.TURN_TOO_SLOW, actual: 20, allowed: 20 } }])
    expect(play(ROTATION, '6 2 4 8*19 6 5*2 5+LP').result.success).toBe(false)
  })

  it('flags a limit only when no other way to read the input has room', () => {
    expect(play(FIREBALL, '4 1 2 3*11 6+LP').closeCalls).toEqual([])
    expect(play(FIREBALL, '4 1 2 3*12 6+LP').closeCalls).toMatchObject([{ cause: { kind: ATTEMPT_CAUSE_KIND.MOTION_STEP_TOO_SLOW, actual: 12, allowed: 12 } }])
    expect(play(FIREBALL, '4 1 2 3*13 6+LP').result.success).toBe(false)

    const inOrder = (frames: string) => play(ROTATION, frames, SF6, { inputs: ['4268'] })
    expect(inOrder('4 2 6*17 9 8+LP').closeCalls).toEqual([])
    expect(inOrder('4 2 6*18 9 8+LP').closeCalls).toMatchObject([{ cause: { kind: ATTEMPT_CAUSE_KIND.TURN_TOO_SLOW } }])
    expect(inOrder('4 2 6*19 9 8+LP').result.success).toBe(false)
  })

  it('counts the release that a repeated button needs as part of the shortest link', () => {
    const link = (max: number, frames: string) => play({ id: 'link', name: 'Link', input: 'LP > LP', stageGaps: { min: 1, max } }, frames, PLAIN_GAME).closeCalls
    expect(link(2, '5+LP 5-LP 5+LP')).toEqual([])
    expect(link(3, '5+LP 5-LP 5 5+LP')).toHaveLength(1)
  })

  it('flags motion step gaps, turn duration, cancels, max holds, and follow-up links', () => {
    const slowStep = play(FIREBALL, '2 3*11 6+LP')
    expect(slowStep.review.badge).toMatchObject({
      tone: FEEDBACK_TONE.WARNING,
      reason: 'Moving from 3 to 6 took 11 frames, the limit.',
      cue: 'Move from 3 to 6 sooner.',
    })

    const slowTurn = play(ROTATION, '6 2*18 4 8+LP')
    expect(slowTurn.review.badge).toMatchObject({
      tone: FEEDBACK_TONE.WARNING,
      reason: 'After its first direction, the motion took 20 frames, the limit.',
      cue: 'Move from 2 to 4 sooner.',
    })

    const lateCancel = play(DRIVE_RUSH, '5+MP+MK 5-MP-MK 5*7 6 5 6')
    expect(lateCancel.review.badge).toMatchObject({
      tone: FEEDBACK_TONE.WARNING,
      reason: 'The cancel came on the last frame that counts.',
      cue: 'Cancel sooner.',
    })

    const maxHold = play({ id: 'hold', name: 'Hold', input: '236[LP]', holdDurations: { min: 4, max: 8 } }, '2 3 6+LP 6*7 6-LP', PLAIN_GAME)
    expect(maxHold.review.badge).toMatchObject({
      tone: FEEDBACK_TONE.WARNING,
      reason: 'Hold of LP lasted 8 frames, the limit.',
      cue: 'Release LP sooner.',
    })

    const lateFollowUp = play({ id: 'link', name: 'Link', input: 'MP > LK', stageGaps: { min: 4, max: 12 } }, '5+MP 5-MP 5*10 5+LK', PLAIN_GAME)
    expect(lateFollowUp.review.badge).toMatchObject({
      tone: FEEDBACK_TONE.WARNING,
      reason: 'The follow-up came on the last frame that counts.',
      cue: 'Press the follow-up sooner.',
    })

    const oneFrameLink = play({ id: 'tight', name: 'Tight', input: 'MP > LK', stageGaps: { min: 10, max: 10 } }, '5+MP 5-MP 5*8 5+LK', PLAIN_GAME)
    expect(oneFrameLink.closeCalls).toEqual([])
    expect(oneFrameLink.review.badge).toMatchObject({ tone: FEEDBACK_TONE.SUCCESS, title: 'Perfect' })
  })

  it('lists non-driving close calls after retries and ignores failed attempts', () => {
    const afterRetries = play(FIREBALL, '2 3 5*20 2 3 5*20 2 3 5*20 2 3 5*20 2 3 6 5*8 5+LP')
    expect(afterRetries.review.badge).toMatchObject({
      tone: FEEDBACK_TONE.WARNING,
      title: 'Sloppy',
      reason: 'It took 5 tries.',
    })
    expect(afterRetries.review.details).toContain('LP came on the last frame that counts.')

    const scoreTooLow = play(FIREBALL, '2 3 6 5*8 5+LP', SF6, { minScore: 100 })
    expect(scoreTooLow.result.success).toBe(false)
    expect(scoreTooLow.closeCalls).toEqual([])
    expect(scoreTooLow.review.badge.tone).toBe(FEEDBACK_TONE.FAILURE)
  })

  it('reworks grade thresholds, tones, retries, and extra buttons', () => {
    const sloppyRetries = play(FIREBALL, '5*97 2*5 3 6*3 5*24 2*3 3*3 6*3 5*9 2*5 3 6*3 5*14 2*4 3*2 6*4 6+LP*9')
    expect(sloppyRetries.result.report).toMatchObject({ grade: INPUT_GRADE.SLOPPY, score: 40, failedTries: 3 })
    expect(sloppyRetries.review.badge).toMatchObject({ tone: FEEDBACK_TONE.WARNING, title: 'Sloppy', reason: 'It took 4 tries.' })

    expect(play(FIREBALL, '2 3 6+LP').review.badge).toMatchObject({ tone: FEEDBACK_TONE.SUCCESS, title: 'Perfect' })
    expect(play(FIREBALL, '2 3 6 5+LP').review.badge).toMatchObject({ tone: FEEDBACK_TONE.SUCCESS, title: 'Near-perfect' })
    expect(play(FIREBALL, '2 3 6 5*3 5+LP').review.badge).toMatchObject({ tone: FEEDBACK_TONE.SUCCESS, title: 'Good' })
    expect(play(FIREBALL, '2 3 6 5*4 5+LP').review.badge).toMatchObject({ tone: FEEDBACK_TONE.WARNING, title: 'Fair' })
    expect(play(FIREBALL, '2 3 6 5*7 5+LP').review.badge).toMatchObject({ tone: FEEDBACK_TONE.WARNING, title: 'Sloppy' })

    const oneRetry = play(FIREBALL, '2 3 5*20 2 3 6+LP')
    expect(oneRetry.review.badge).toMatchObject({ tone: FEEDBACK_TONE.WARNING, title: 'Good', reason: 'It took 2 tries.' })

    const postMoveExtra = play(FIREBALL, '2 3 6+MP 5-MP 5 5+HP 5-HP')
    expect(postMoveExtra.result.report).toMatchObject({ grade: INPUT_GRADE.GOOD, score: 80 })
    expect(postMoveExtra.review.badge).toMatchObject({
      tone: FEEDBACK_TONE.WARNING,
      title: 'Good',
      reason: 'Extra press of HP.',
      cue: 'Press only the buttons for 236P.',
    })
    expect(postMoveExtra.review.details).toEqual([])

    const postMoveMash = play(FIREBALL, '2 3 6+MP 5-MP 5+HP 5-HP 5+HK 5-HK')
    expect(postMoveMash.result.report).toMatchObject({ grade: INPUT_GRADE.FAIR, score: 60 })
    expect(postMoveMash.review.badge).toMatchObject({
      tone: FEEDBACK_TONE.WARNING,
      title: 'Fair',
      reason: '2 extra button presses (HP and HK).',
    })

    const spareAfterMove = play(OVERDRIVE_FIREBALL, '2 3 6+LP+MP 6+HP')
    expect(spareAfterMove.review.badge).toMatchObject({ tone: FEEDBACK_TONE.SUCCESS, title: 'Perfect' })

    const pressAfterDash = play(FORWARD_DASH, '6 5 6 5*3 5+LP 5-LP')
    expect(pressAfterDash.review.badge).toMatchObject({ reason: 'Extra press of LP.', cue: 'Enter 66 without pressing buttons.' })

    const latePostMovePress = play(FIREBALL, '2 3 6+MP 5-MP 5*15 5+HP 5-HP')
    expect(latePostMovePress.result.report).toMatchObject({ grade: INPUT_GRADE.PERFECT, extraButtons: [] })
    expect(latePostMovePress.review.badge).toMatchObject({ tone: FEEDBACK_TONE.SUCCESS, title: 'Perfect' })

    const lateWithExtra = play(FIREBALL, '2 3 6 5*4 5+MP 5-MP 5+HP 5-HP')
    expect(lateWithExtra.review.badge).toMatchObject({
      tone: FEEDBACK_TONE.WARNING,
      title: 'Fair',
      reason: 'MP was 5 frames late.',
    })
    expect(lateWithExtra.review.details).toEqual(['Extra press of HP.'])
  })

  it('names every flaw of a move that scored too low, and first the one that cost the most', () => {
    const lateWithExtra = play(FIREBALL, '2 3 6*4 6+LP 5+HK', SF6, { minScore: 75 })
    expect(lateWithExtra.result).toMatchObject({ success: false, report: { score: 70 } })
    expect(lateWithExtra.review.badge.reason).toBe('236P scored 70. LP was 4 frames late.')
    expect(lateWithExtra.review.details).toEqual(['Extra press of HK.'])

    const onlyExtra = play(FIREBALL, '2 3 6+LP 5+HK', SF6, { minScore: 90 })
    expect(onlyExtra.review.badge.reason).toBe('236P scored 80. Extra press of HK.')
    expect(onlyExtra.review.details).toEqual([])
  })

  it('counts a second press of a button that is already part of the chord', () => {
    const wideWindow = { inputReader: { ...TEST_INPUT_READER, simultaneousButtonWindow: 3 } }
    expect(play(OVERDRIVE_FIREBALL, '2 3 6+LP+MP 6+HP', wideWindow).result.report?.extraButtons).toEqual([])
    expect(play(OVERDRIVE_FIREBALL, '2 3 6+LP+MP 6-LP 6+LP', wideWindow).result.report?.extraButtons).toMatchObject([{ button: 'LP' }])
  })
})
