import { DEFAULT_FRAMES_PER_SECOND } from '@/features/training/constants'

const MILLISECONDS_PER_SECOND = 1000
export const FRAME_MILLISECONDS = MILLISECONDS_PER_SECOND / DEFAULT_FRAMES_PER_SECOND
const FRAME_JITTER_SLACK_RATIO = 0.5
const MAX_FRAMES_PER_ADVANCE = 8
const MAX_CATCH_UP_MS = FRAME_MILLISECONDS * (MAX_FRAMES_PER_ADVANCE - 1)

type FrameClock = {
  advance: (nowMs: number) => number[]
}

export function createFrameClock(): FrameClock {
  let nextBoundary: number | undefined
  return {
    advance(nowMs) {
      if (nextBoundary === undefined || nowMs - nextBoundary > MAX_CATCH_UP_MS) nextBoundary = nowMs - FRAME_MILLISECONDS * FRAME_JITTER_SLACK_RATIO
      const boundaries: number[] = []
      while (nextBoundary <= nowMs && boundaries.length < MAX_FRAMES_PER_ADVANCE) {
        boundaries.push(nextBoundary)
        nextBoundary += FRAME_MILLISECONDS
      }
      return boundaries
    },
  }
}
