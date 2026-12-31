import type { SessionState } from '@/engine'
import { drawInteger } from '@/engine/random'
import {
  GAME_MODE_END_BEHAVIOR,
  GAME_MODE_STATUS,
  type AttemptProgress,
  type GameModeProgress,
  type GameModeSessionOptions,
  type OutcomeResetFrames,
} from './types'

const DEFAULT_OUTCOME_RESET_FRAMES: Required<OutcomeResetFrames> = { failure: 90, success: 120 }

export function createAttemptProgress(message: string, attemptStartedAtTick: number): AttemptProgress {
  return { status: GAME_MODE_STATUS.READY, message, details: [], attemptStartedAtTick }
}

export function isOutcome({ status }: Pick<GameModeProgress, 'status'>): boolean {
  return status === GAME_MODE_STATUS.SUCCESS || status === GAME_MODE_STATUS.FAILURE
}

export function isAttemptOpen({ attemptStartedAtTick }: Pick<GameModeProgress, 'attemptStartedAtTick'>, tick: number): boolean {
  return tick >= attemptStartedAtTick
}

export function isAttemptResetDue({ resetAtTick }: Pick<GameModeProgress, 'resetAtTick'>, tick: number): boolean {
  return resetAtTick !== undefined && tick >= resetAtTick
}

function isLastAttempt({ status, finished }: GameModeProgress, { endBehavior }: GameModeSessionOptions): boolean {
  return finished === true
    || endBehavior === GAME_MODE_END_BEHAVIOR.STOP
    || (endBehavior === GAME_MODE_END_BEHAVIOR.STOP_ON_SUCCESS && status === GAME_MODE_STATUS.SUCCESS)
}

export function shouldStopGameMode(progress: GameModeProgress, options: GameModeSessionOptions): boolean {
  return isOutcome(progress) && isLastAttempt(progress, options)
}

export function configureOutcomeReset(
  progress: GameModeProgress,
  previousStatus: GameModeProgress['status'],
  state: Pick<SessionState, 'tick' | 'randomState'>,
  options: GameModeSessionOptions,
  resetFrames: OutcomeResetFrames = {},
) {
  if (isOutcome({ status: previousStatus }) || !isOutcome(progress)) return
  if (isLastAttempt(progress, options)) {
    progress.resetAtTick = undefined
    return
  }
  const outcome = progress.status === GAME_MODE_STATUS.SUCCESS ? GAME_MODE_STATUS.SUCCESS : GAME_MODE_STATUS.FAILURE
  const delay = resetFrames[outcome] ?? DEFAULT_OUTCOME_RESET_FRAMES[outcome]
  const delayFrames = typeof delay === 'number' ? delay : drawInteger(state, delay)
  progress.resetAtTick = Math.max(state.tick + 1, (progress.outcomeAtTick ?? state.tick) + delayFrames)
}
