import { describe, expect, it } from 'vitest'
import { configureOutcomeReset, createAttemptProgress, isAttemptOpen, isAttemptResetDue, isOutcome, shouldStopGameMode } from './attempt-lifecycle'
import type { GameModeProgress, GameModeSessionOptions } from './types'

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
      configureOutcomeReset(progress, previousStatus, 100, options)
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
})
