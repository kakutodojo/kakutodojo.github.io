import { describe, expect, it } from 'vitest'
import { INPUT_EDGE_KIND, INPUT_EDGE_SOURCE, type InputSourceHold } from '@/engine'
import { DIRECTION_STEP, NEUTRAL_NUMPAD_DIRECTION } from '@/engine/implementations/2d/directions'
import { DEFAULT_COUNTDOWN_FRAMES } from '@/engine/implementations/game-modes/input-exercise-goal'
import type { InputExercise } from '@/features/training/types'
import { COUNTDOWN, startTestDrill, WAIT_FOR_TIMEOUT } from '@tests/drill'
import { getPracticeGame, SF6_GAME_ID } from '@tests/games'
import { ATTEMPT_CAUSE_KIND, getAttemptCause, MISS_SUBJECT } from './attempt-cause'
import { describeSessionDiagnosis } from './diagnosis-text'
import { FEEDBACK_TONE } from './drill-feedback'
import { resolveDrillOptions } from './drill-options'
import type { DrillAttempt } from './drill-session'
import { getAttemptTiming } from './input-timing'
import {
  CONSISTENCY_METRIC_KIND,
  DIAGNOSIS_CAUSE_GROUP,
  DIAGNOSIS_SCOPE,
  getAttemptCauseGroup,
  getAttemptEvidence,
  getSessionDiagnosis,
} from './session-diagnosis'
import { resolveTrainerSettings } from './trainer-settings'

const SF6 = getPracticeGame(SF6_GAME_ID)
const CLASSIC = SF6.inputSchemes!.find(({ id }) => id === 'classic')!
const RESET_GAP_FRAMES = 150
const SETTLE_FRAMES = 20
const FIREBALL = SF6.inputExercises!.find(({ id }) => id === 'qcf-p')!
const OVERDRIVE_FIREBALL = SF6.inputExercises!.find(({ id }) => id === 'qcf-pp')!
const CHARGE_BACK = SF6.inputExercises!.find(({ id }) => id === 'charge-back-p')!
const FORWARD_DASH = SF6.inputExercises!.find(({ id }) => id === 'dash')!
const DRIVE_RUSH = SF6.inputExercises!.find(({ id }) => id === 'drive-rush')!
const DRAGON_PUNCH = SF6.inputExercises!.find(({ id }) => id === 'dp-p')!

function runAttempts(exercise: InputExercise, attemptFrames: readonly string[], { delay = 0, countdown = COUNTDOWN } = {}) {
  const options = resolveDrillOptions({ reps: attemptFrames.length, delay }, resolveTrainerSettings(undefined, SF6), exercise)
  const { run, drill, context } = startTestDrill({ exercise, scheme: CLASSIC, game: SF6, options, directionNotation: CLASSIC.directionNotation })
  const resetGap = `${NEUTRAL_NUMPAD_DIRECTION}*${RESET_GAP_FRAMES}`
  const { attempts } = run(`${countdown} ${attemptFrames.join(` ${resetGap} `)} ${NEUTRAL_NUMPAD_DIRECTION}*${SETTLE_FRAMES}`)
  return { attempts, drill, context }
}

describe('session diagnosis', () => {
  it('groups accepted timing offsets and missed checks under shared cause groups', () => {
    expect(getAttemptCauseGroup({ kind: ATTEMPT_CAUSE_KIND.PERFECT })).toBeUndefined()
    expect(getAttemptCauseGroup({
      kind: ATTEMPT_CAUSE_KIND.BUTTON_TIMING,
      button: 'LP',
      cueButtons: ['LP'],
      isRelease: false,
      direction: DIRECTION_STEP.FORWARD,
      offsetFrames: 2,
    })).toBe(DIAGNOSIS_CAUSE_GROUP.LATE_BUTTON)
    expect(getAttemptCauseGroup({
      kind: ATTEMPT_CAUSE_KIND.BUTTON_TOO_LATE,
      actual: 11,
      allowed: 9,
      subject: MISS_SUBJECT.MOVE,
      buttons: ['LP'],
      isPartOfStage: false,
      needed: {},
    })).toBe(DIAGNOSIS_CAUSE_GROUP.LATE_BUTTON)
    expect(getAttemptCauseGroup({
      kind: ATTEMPT_CAUSE_KIND.RULE_SCORE_TOO_LOW,
      score: 80,
      scoreCause: { kind: ATTEMPT_CAUSE_KIND.CHORD_SPREAD, buttons: ['LP', 'MP'], offsetFrames: 1 },
    })).toBe(DIAGNOSIS_CAUSE_GROUP.CHORD_SPREAD)
  })

  it('returns undefined when no attempts were completed', () => {
    const { drill } = runAttempts(FIREBALL, ['2 3 6+LP'])
    expect(getSessionDiagnosis([], drill)).toBeUndefined()
  })

  it('groups recurring miss causes, lists other causes, picks a representative rep, and marks evidence', () => {
    const { attempts, drill, context } = runAttempts(FIREBALL, [
      '2 3 6 5*10 5+LP 5-LP',
      '2 3 6 5*11 5+LP 5-LP',
      '2 6+LP 5-LP',
      '2 3 6+LP 5-LP',
    ])
    const diagnosis = getSessionDiagnosis(attempts, drill)!
    expect(diagnosis.scope).toBe(DIAGNOSIS_SCOPE.MISSES)
    expect(diagnosis.scopedAttempts).toBe(3)
    expect(diagnosis.primaryCause).toMatchObject({
      group: DIAGNOSIS_CAUSE_GROUP.LATE_BUTTON,
      count: 2,
      representativeIndex: 1,
    })
    expect(diagnosis.otherCauses).toMatchObject([
      { group: DIAGNOSIS_CAUSE_GROUP.SKIPPED_DIRECTION, count: 1, representativeIndex: 2 },
    ])

    const text = describeSessionDiagnosis(diagnosis, context)
    expect(text.headline).toBe('Late button timing caused 2 of 3 misses.')
    expect(text.cue).toBe('Press LP as you reach 6.')
    expect(text.primaryAttemptIndex).toBe(1)
    expect(text.otherCauses).toEqual([
      { group: DIAGNOSIS_CAUSE_GROUP.SKIPPED_DIRECTION, label: 'Skipped a direction', count: 1, attemptIndex: 2 },
    ])
    expect(text.consistency).toBe('P averaged 7.7 frames after forward (6), ranging from 0 to 12 across 3 measured reps.')

    const lateRep = attempts[1]!
    const lateCause = getAttemptCause(lateRep.result, drill)
    const evidence = getAttemptEvidence(lateRep, lateCause)
    expect(evidence).toEqual({
      startTick: lateRep.result.report!.analysis.missed!.at(-1)!.tick,
      endTick: lateRep.result.report!.analysis.missed!.at(-1)!.tick,
      tone: FEEDBACK_TONE.FAILURE,
    })
  })

  it('excludes incomplete motions from button-after-direction consistency so only comparable reps are averaged', () => {
    const { attempts, drill } = runAttempts(FIREBALL, [
      '2 3 5+LP 5-LP',
      '2 3 6+LP 5-LP',
    ])
    const diagnosis = getSessionDiagnosis(attempts, drill)!
    expect(diagnosis.consistency).toBeUndefined()
  })

  it('reports when there is no recurring cause across multiple misses', () => {
    const { attempts, drill, context } = runAttempts(FIREBALL, [
      '2 3 6 5*10 5+LP 5-LP',
      '2 6+LP 5-LP',
    ])
    const diagnosis = getSessionDiagnosis(attempts, drill)!
    expect(diagnosis.primaryCause).toBeUndefined()
    expect(diagnosis.otherCauses).toHaveLength(2)

    const text = describeSessionDiagnosis(diagnosis, context)
    expect(text.headline).toBe('No single recurring cause across 2 misses.')
    expect(text.primaryAttemptIndex).toBeUndefined()
    expect(text.otherCauses.map(({ label }) => label)).toEqual(['Skipped a direction', 'Late button timing'])
  })

  it('surfaces a recurring timing issue on an all-success run with warning evidence', () => {
    const { attempts, drill, context } = runAttempts(FIREBALL, [
      '2 3 6 5*3 5+LP 5-LP',
      '2 3 6 5*4 5+LP 5-LP',
      '2 3 6+LP 5-LP',
    ])
    const diagnosis = getSessionDiagnosis(attempts, drill)!
    expect(diagnosis.scope).toBe(DIAGNOSIS_SCOPE.SUCCESSES)
    expect(diagnosis.primaryCause).toMatchObject({
      group: DIAGNOSIS_CAUSE_GROUP.LATE_BUTTON,
      count: 2,
    })

    const text = describeSessionDiagnosis(diagnosis, context)
    expect(text.headline).toBe('Late button timing lowered the grade on 2 of 3 reps.')
    expect(text.cue).toBe('Press LP as you reach 6.')
    expect(text.consistency).toBe('P averaged 3 frames after forward (6), ranging from 0 to 5 across 3 measured reps.')

    const imperfectRep = attempts[1]!
    const evidence = getAttemptEvidence(imperfectRep, getAttemptCause(imperfectRep.result, drill))
    expect(evidence?.tone).toBe(FEEDBACK_TONE.WARNING)
    expect(evidence?.startTick).toBe(imperfectRep.result.tick)
  })

  it('explicitly says when an all-success run has no recurring timing issue', () => {
    const { attempts, drill, context } = runAttempts(FIREBALL, [
      '2 3 6+LP 5-LP',
      '2 3 6+LP 5-LP',
    ])
    const diagnosis = getSessionDiagnosis(attempts, drill)!
    expect(diagnosis.scope).toBe(DIAGNOSIS_SCOPE.SUCCESSES)
    expect(diagnosis.primaryCause).toBeUndefined()
    expect(diagnosis.otherCauses).toEqual([])
    expect(getAttemptEvidence(attempts[0]!, getAttemptCause(attempts[0]!.result, drill))).toBeUndefined()

    const text = describeSessionDiagnosis(diagnosis, context)
    expect(text.headline).toBe('No recurring timing issues across 2 successful reps.')
    expect(text.consistency).toBe('P averaged 0 frames after forward (6), ranging from 0 to 0 across 2 measured reps.')
  })

  it('uses the right consistency metric for charge, dash, drive rush, variable-ending, and chord drills', () => {
    const charge = runAttempts(CHARGE_BACK, ['4*45 6+LP 5-LP', '4*48 6+LP 5-LP'])
    const chargeDiagnosis = getSessionDiagnosis(charge.attempts, charge.drill)!
    expect(chargeDiagnosis.consistency).toMatchObject({ kind: CONSISTENCY_METRIC_KIND.CHARGE_HOLD, count: 2, min: 45, max: 48 })
    expect(describeSessionDiagnosis(chargeDiagnosis, charge.context).consistency).toBe(
      'Charge on back (4) averaged 46.5 frames, ranging from 45 to 48 across 2 measured reps.',
    )

    const dash = runAttempts(FORWARD_DASH, ['6 5 6', '6 5*3 6'])
    const dashDiagnosis = getSessionDiagnosis(dash.attempts, dash.drill)!
    expect(dashDiagnosis.consistency).toMatchObject({ kind: CONSISTENCY_METRIC_KIND.MOTION_LENGTH, count: 2, min: 3, max: 5 })
    expect(describeSessionDiagnosis(dashDiagnosis, dash.context).consistency).toBe(
      'Completed length averaged 4 frames, ranging from 3 to 5 across 2 successful reps.',
    )

    const driveRush = runAttempts(DRIVE_RUSH, ['5+MP+MK 6 5 6 5-MP-MK', '5+MP+MK 6 5*3 6 5-MP-MK'])
    const driveRushDiagnosis = getSessionDiagnosis(driveRush.attempts, driveRush.drill)!
    expect(driveRushDiagnosis.consistency).toMatchObject({ kind: CONSISTENCY_METRIC_KIND.CANCEL_LENGTH, count: 2 })
    expect(describeSessionDiagnosis(driveRushDiagnosis, driveRush.context).consistency).toContain('averaged')

    const dp = runAttempts(DRAGON_PUNCH, ['6 2 3+LP 5-LP', '6 2 6 5 5+LP 5-LP'])
    const dpDiagnosis = getSessionDiagnosis(dp.attempts, dp.drill)!
    expect(dpDiagnosis.consistency).toMatchObject({ kind: CONSISTENCY_METRIC_KIND.BUTTON_AFTER_DIRECTION, direction: undefined, count: 2, min: 0, max: 2 })
    expect(describeSessionDiagnosis(dpDiagnosis, dp.context).consistency).toBe(
      'P averaged 1 frame after the last direction, ranging from 0 to 2 across 2 measured reps.',
    )

    const chain = runAttempts({ id: 'chain', name: 'Chain', input: 'MP > LK', stageGaps: { min: 10, max: 20 } }, ['5+MP 5-MP 5*10 5+LK 5-LK', '5+MP 5-MP 5*14 5+LK 5-LK'])
    expect(getSessionDiagnosis(chain.attempts, chain.drill)!.consistency).toMatchObject({ kind: CONSISTENCY_METRIC_KIND.FOLLOW_UP_GAP, count: 2, min: 12, max: 16 })

    const od = runAttempts(OVERDRIVE_FIREBALL, ['2 3 6+LP+MP 5-LP-MP', '2 3 6+LP+MP 5-LP-MP'])
    const firstPressMs = 100
    const pressDurationMs = 40
    const holds = (gapMs: number): InputSourceHold[] => [
      { sourceId: 'KeyT', startMs: firstPressMs, endMs: firstPressMs + pressDurationMs, source: INPUT_EDGE_SOURCE.EVENT, inputs: [{ input: 'LP', inputKind: INPUT_EDGE_KIND.BUTTON }] },
      { sourceId: 'KeyY', startMs: firstPressMs + gapMs, endMs: firstPressMs + gapMs + pressDurationMs, source: INPUT_EDGE_SOURCE.EVENT, inputs: [{ input: 'MP', inputKind: INPUT_EDGE_KIND.BUTTON }] },
    ]
    const odAttempts: DrillAttempt[] = od.attempts.map((attempt, index) => ({
      ...attempt,
      timing: getAttemptTiming({
        goal: od.drill.goal,
        attempt: { frames: [], goTick: 0, endTick: 0, inputDelayFrames: 0, startMs: 0, closedMs: 300 },
        holds: holds(index === 0 ? 6 : 18),
        facing: 1,
        hasCancelledMove: false,
      }),
    }))
    const odDiagnosis = getSessionDiagnosis(odAttempts, od.drill)!
    expect(odDiagnosis.consistency).toMatchObject({ kind: CONSISTENCY_METRIC_KIND.BUTTON_GAP, count: 2, min: 6, max: 18 })
    expect(describeSessionDiagnosis(odDiagnosis, od.context).consistency).toBe(
      'Gap between the two buttons averaged 12 ms, ranging from 6 ms to 18 ms across 2 measured chords.',
    )
  })

  it('measures every button from the start of the last direction', () => {
    const forwardPunch = { id: 'forward-punch', name: 'Forward Punch', input: '6P' }
    const { attempts, drill } = runAttempts(forwardPunch, ['6*4 5*15 5+LP 5-LP', '6*6 6+LP 5-LP'])
    expect(attempts.map(({ result }) => result.success)).toEqual([false, true])
    expect(getSessionDiagnosis(attempts, drill)!.consistency).toMatchObject({ kind: CONSISTENCY_METRIC_KIND.BUTTON_AFTER_DIRECTION, min: 6, max: 19 })
  })

  it('does not treat a cancel that started too late as a button after a direction', () => {
    const { attempts, drill } = runAttempts(DRIVE_RUSH, [`6 5 6 6+MP+MK 5-MP-MK ${WAIT_FOR_TIMEOUT}`, `6 5 6 6+MP+MK 5-MP-MK ${WAIT_FOR_TIMEOUT}`])
    expect(attempts.map(({ result }) => result.success)).toEqual([false, false])
    expect(getSessionDiagnosis(attempts, drill)!.consistency).toBeUndefined()
  })

  it.each([
    [-3, -1, 'LP averaged 2 frames before forward (6), ranging from 1 to 3 across 2 measured reps.'],
    [-3, 1, 'LP averaged 1 frame before forward (6), ranging from 3 frames before to 1 frame after across 2 measured reps.'],
    [-1, 3, 'LP averaged 1 frame after forward (6), ranging from 1 frame before to 3 frames after across 2 measured reps.'],
  ])('describes offsets from %i to %i without signs', (min, max, text) => {
    const { attempts, drill, context } = runAttempts({ id: 'light', name: 'Light', input: '236LP' }, ['2 3 6+LP 5-LP', '2 3 6+LP 5-LP'])
    const diagnosis = getSessionDiagnosis(attempts, drill)!
    const { consistency } = diagnosis
    if (consistency?.kind !== CONSISTENCY_METRIC_KIND.BUTTON_AFTER_DIRECTION) throw new Error('The drill has no button offsets.')
    expect(describeSessionDiagnosis({ ...diagnosis, consistency: { ...consistency, min, max, average: (min + max) / 2 } }, context).consistency).toBe(text)
  })

  it('lists no miss causes when successful reps have different flaws', () => {
    const { attempts, drill } = runAttempts(FIREBALL, ['2 3 6 5*3 5+LP 5-LP', '2 3*4 6+LP 5-LP'])
    expect(getSessionDiagnosis(attempts, drill)).toMatchObject({ scope: DIAGNOSIS_SCOPE.SUCCESSES, primaryCause: undefined, otherCauses: [] })
  })

  it('marks the first frame that the game read when an input started before “Go!”', () => {
    const delay = 4
    const { attempts, drill } = runAttempts(CHARGE_BACK, ['4*30 6+LP 5-LP'], { delay, countdown: `4*${DEFAULT_COUNTDOWN_FRAMES}` })
    const [attempt] = attempts
    const cause = getAttemptCause(attempt!.result, drill)
    expect(cause.kind).toBe(ATTEMPT_CAUSE_KIND.STARTED_BEFORE_GO)
    const firstReadTick = attempt!.times.goTick + delay
    expect(getAttemptEvidence(attempt!, cause)).toMatchObject({ startTick: firstReadTick, endTick: firstReadTick })
  })

  it('marks evidence for failed double-tap and timeout attempts without going out of bounds', () => {
    const { attempts, drill } = runAttempts(FORWARD_DASH, [`6*10 5 6 ${WAIT_FOR_TIMEOUT}`])
    const attempt = attempts[0]!
    const evidence = getAttemptEvidence(attempt, getAttemptCause(attempt.result, drill))
    expect(evidence).toBeDefined()
    expect(evidence!.startTick).toBeGreaterThanOrEqual(attempt.times.goTick)
    expect(evidence!.endTick).toBeLessThanOrEqual(attempt.times.endTick)
    expect(evidence!.tone).toBe(FEEDBACK_TONE.FAILURE)
  })

  it('names recurring close calls that kept a perfect grade', () => {
    const { attempts, drill, context } = runAttempts(FORWARD_DASH, ['6*8 5 6', '6*8 5 6'])
    const diagnosis = getSessionDiagnosis(attempts, drill)!
    expect(diagnosis.primaryCause).toMatchObject({ group: DIAGNOSIS_CAUSE_GROUP.CLOSE_CALL, count: 2 })
    expect(describeSessionDiagnosis(diagnosis, context)).toMatchObject({
      headline: 'Timing was at the limit on 2 of 2 reps.',
      cue: 'Release forward (6) sooner.',
    })
  })

  it('groups recurring extra button presses and marks post-move press evidence', () => {
    const { attempts, drill, context } = runAttempts(FIREBALL, [
      '2 3 6+MP 5-MP 5 5+HP 5-HP',
      '2 3 6+MP 5-MP 5 5+HK 5-HK',
    ])
    const diagnosis = getSessionDiagnosis(attempts, drill)!
    expect(diagnosis.scope).toBe(DIAGNOSIS_SCOPE.SUCCESSES)
    expect(diagnosis.primaryCause).toMatchObject({ group: DIAGNOSIS_CAUSE_GROUP.EXTRA_BUTTONS, count: 2 })
    expect(describeSessionDiagnosis(diagnosis, context).headline).toBe('Extra button presses lowered the grade on 2 of 2 reps.')

    const attempt = attempts[1]!
    const cause = getAttemptCause(attempt.result, drill)
    const evidence = getAttemptEvidence(attempt, cause)
    expect(evidence).toEqual({
      startTick: attempt.result.tick + 3,
      endTick: attempt.result.tick + 3,
      tone: FEEDBACK_TONE.WARNING,
    })
  })
})
