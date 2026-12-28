import { describe, expect, it } from 'vitest'
import { createRandomState } from '@/engine/random'
import { configureOutcomeReset, createAttemptProgress, isAttemptOpen, isAttemptResetDue, isOutcome, shouldStopGameMode } from './attempt-lifecycle'
import { GAME_MODE_END_BEHAVIOR, GAME_MODE_STATUS, type GameModeProgress, type GameModeSessionOptions } from './types'

const OUTCOME_TICK = 100

function createProgress(overrides: Partial<GameModeProgress> = {}): GameModeProgress {
  return { ...createAttemptProgress('', 0), attempts: 0, successes: 0, streak: 0, status: 'active', ...overrides }
}

function withEndBehavior(endBehavior: GameModeSessionOptions['endBehavior']): GameModeSessionOptions {
  return { endBehavior, lockControlsOnOutcome: true }
}

describe('attempt lifecycle', () => {
  it('treats only success and failure as an outcome', () => {
    expect((['ready', 'active', 'success', 'failure'] as const).map((status) => isOutcome({ status }))).toEqual([false, false, true, true])
  })

  it('opens an attempt after its countdown and resets it when due', () => {
    expect([4, 5].map((tick) => isAttemptOpen({ attemptStartedAtTick: 5 }, tick))).toEqual([false, true])
    expect([4, 5].map((tick) => isAttemptResetDue({ resetAtTick: 5 }, tick))).toEqual([false, true])
    expect(isAttemptResetDue({}, 5)).toBe(false)
  })

  it('stops according to the end behavior or once the mode is finished', () => {
    const stops = (status: 'success' | 'failure', endBehavior: GameModeSessionOptions['endBehavior'], finished = false) => (
      shouldStopGameMode(createProgress({ status, finished }), withEndBehavior(endBehavior))
    )
    expect([stops('success', 'stop'), stops('failure', 'stop')]).toEqual([true, true])
    expect([stops('success', 'stop-on-success'), stops('failure', 'stop-on-success')]).toEqual([true, false])
    expect([stops('success', 'repeat'), stops('failure', 'repeat')]).toEqual([false, false])
    expect(stops('failure', 'repeat', true)).toBe(true)
    expect(shouldStopGameMode(createProgress(), withEndBehavior('stop'))).toBe(false)
  })

  it('schedules one reset per outcome', () => {
    const schedule = (progress: GameModeProgress, previousStatus: GameModeProgress['status'], options = withEndBehavior('repeat')) => {
      configureOutcomeReset(progress, previousStatus, { tick: OUTCOME_TICK, randomState: [] }, options)
      return progress.resetAtTick
    }
    expect(schedule(createProgress({ status: 'success' }), 'active')).toBe(220)
    expect(schedule(createProgress({ status: 'failure' }), 'active')).toBe(190)
    expect(schedule(createProgress({ status: 'success' }), 'success')).toBeUndefined()
    expect(schedule(createProgress(), 'active')).toBeUndefined()
    expect(schedule(createProgress({ status: 'failure' }), 'active', withEndBehavior('stop-on-success'))).toBe(190)
    expect(schedule(createProgress({ status: 'failure' }), 'active', withEndBehavior('stop'))).toBeUndefined()
    expect(schedule(createProgress({ status: 'success', finished: true }), 'active')).toBeUndefined()
  })

  it('draws a ranged reset only when it schedules one', () => {
    const resetFrames = { success: { min: 5, max: 20 }, failure: 30 }
    const seed = 1
    const initialRandomState = createRandomState(seed)
    const schedule = (
      overrides: Partial<GameModeProgress>,
      previousStatus: GameModeProgress['status'] = GAME_MODE_STATUS.ACTIVE,
      endBehavior: GameModeSessionOptions['endBehavior'] = GAME_MODE_END_BEHAVIOR.REPEAT,
    ) => {
      const progress = createProgress(overrides)
      const state = { tick: OUTCOME_TICK, randomState: initialRandomState }
      configureOutcomeReset(progress, previousStatus, state, withEndBehavior(endBehavior), resetFrames)
      return { resetAtTick: progress.resetAtTick, randomState: state.randomState }
    }

    const drawn = schedule({ status: GAME_MODE_STATUS.SUCCESS })
    expect(drawn.resetAtTick).toBeGreaterThanOrEqual(OUTCOME_TICK + resetFrames.success.min)
    expect(drawn.resetAtTick).toBeLessThanOrEqual(OUTCOME_TICK + resetFrames.success.max)
    expect(drawn.randomState).not.toEqual(initialRandomState)

    expect(schedule({ status: GAME_MODE_STATUS.FAILURE })).toEqual({ resetAtTick: OUTCOME_TICK + resetFrames.failure, randomState: initialRandomState })
    for (const undrawn of [
      schedule({ status: GAME_MODE_STATUS.ACTIVE }),
      schedule({ status: GAME_MODE_STATUS.SUCCESS }, GAME_MODE_STATUS.SUCCESS),
      schedule({ status: GAME_MODE_STATUS.SUCCESS }, GAME_MODE_STATUS.ACTIVE, GAME_MODE_END_BEHAVIOR.STOP),
      schedule({ status: GAME_MODE_STATUS.SUCCESS, finished: true }),
    ]) expect(undrawn).toEqual({ resetAtTick: undefined, randomState: initialRandomState })
  })
})
