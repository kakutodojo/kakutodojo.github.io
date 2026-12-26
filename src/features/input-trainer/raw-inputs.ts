import { AXIS_POSITIVE, INPUT_EDGE_SOURCE, type Direction, type InputSourceHold } from '@/engine'
import { getDirectionStep } from '@/engine/implementations/2d/sequence/samples'
import type { SessionInputFrame } from '@/engine/loading/session-input'
import { FRAME_MILLISECONDS } from '@/features/controller/frame-clock'
import type { InputRuns } from '@/features/controller/input-recorder'

type RealFrame = { tick: number; endMs: number }

export type AttemptTimes = {
  frames: readonly RealFrame[]
  goTick: number
  endTick: number
  inputDelayFrames: number
  startMs: number
  closedMs: number
}

type RecordedTiming = SessionInputFrame['timing']

type RawInputLog = {
  add: (tick: number, timing: RecordedTiming) => void
  addHolds: (timing: RecordedTiming) => void
  getHolds: () => readonly InputSourceHold[]
  takeAttempt: (goTick: number, endTick: number) => AttemptTimes
}

function getStartMs({ endMs }: Pick<RealFrame, 'endMs'>): number {
  return endMs - FRAME_MILLISECONDS
}

export function createRawInputLog(inputDelayFrames: number): RawInputLog {
  let frames: RealFrame[] = []
  let holds: InputSourceHold[] = []
  const heldIndexes = new Map<string, number>()

  const addHolds: RawInputLog['addHolds'] = (timing) => {
    for (const hold of timing?.sourceHolds ?? []) {
      const id = `${hold.sourceId}:${hold.startMs}`
      const index = heldIndexes.get(id)
      if (index === undefined) {
        if (hold.endMs === undefined) heldIndexes.set(id, holds.length)
        holds = [...holds, hold]
      } else if (hold.endMs !== undefined) {
        heldIndexes.delete(id)
        holds = [...holds.slice(0, index), hold, ...holds.slice(index + 1)]
      }
    }
  }

  return {
    add(tick, timing) {
      if (timing) frames.push({ tick, endMs: timing.sampledAtMs })
      addHolds(timing)
    },
    addHolds,
    getHolds: () => holds,
    takeAttempt(goTick, endTick) {
      const taken = frames.filter(({ tick }) => tick >= goTick && tick <= endTick)
      const [first] = taken
      // This is the last frame the game read before the attempt ended.
      const lastRead = taken.filter(({ tick }) => tick <= endTick - inputDelayFrames).at(-1)
      const closedMs = (lastRead ?? taken.at(-1) ?? frames.at(-1))?.endMs ?? 0
      // Input delay can make attempt windows overlap.
      frames = frames.filter(({ tick }) => tick > endTick - inputDelayFrames)
      return { frames: taken, goTick, endTick, inputDelayFrames, startMs: first ? getStartMs(first) : closedMs, closedMs }
    },
  }
}

export function beganDuring({ startMs }: InputSourceHold, attempt: Pick<AttemptTimes, 'startMs' | 'closedMs'>): boolean {
  return startMs > attempt.startMs && startMs <= attempt.closedMs
}

type TimelineSpan = { start: number; length: number }

type TimelineBar = TimelineSpan & {
  durationMs?: number
  isCarriedOver: boolean
}

export type RawInputTimeline = {
  startTick: number
  frameCount: number
  reads: readonly (TimelineSpan & { startTick: number; direction?: Direction; pressed: readonly string[] })[]
  sources: readonly { sourceId: string; bars: readonly TimelineBar[] }[]
  hasPolledSource: boolean
}

type RawInputTimelineOptions = {
  attempt: AttemptTimes
  holds: readonly InputSourceHold[]
  runs: InputRuns
  addsInputDelay: boolean
}

export function getRawInputTimeline({ attempt, holds: allHolds, runs, addsInputDelay }: RawInputTimelineOptions): RawInputTimeline {
  const { frames, goTick, endTick, inputDelayFrames, startMs: attemptStartMs } = attempt
  const shiftFrames = addsInputDelay ? inputDelayFrames : 0
  const frameCount = endTick - goTick + 1
  const getUnlimitedPosition = (timeMs: number) => {
    const frame = frames.find(({ endMs }) => timeMs <= endMs)
    if (!frame) return frameCount
    const progress = Math.max(0, timeMs - getStartMs(frame)) / FRAME_MILLISECONDS
    return frame.tick - goTick + progress + shiftFrames
  }
  const getPosition = (timeMs: number) => Math.min(frameCount, getUnlimitedPosition(timeMs))
  // A press on the boundary belongs to the closing frame.
  const getStart = (timeMs: number) => {
    const isOnBoundary = frames.some(({ endMs }) => endMs === timeMs)
    return isOnBoundary ? Math.min(frameCount, Math.max(0, getUnlimitedPosition(timeMs) - 1)) : getPosition(timeMs)
  }
  const holds = allHolds.filter(({ startMs, endMs = Infinity }) => endMs > attemptStartMs && getStart(startMs) < frameCount)
  const getBar = ({ startMs, endMs }: InputSourceHold): TimelineBar => {
    const start = getStart(startMs)
    return {
      start,
      length: (endMs === undefined ? frameCount : getPosition(endMs)) - start,
      durationMs: endMs === undefined ? undefined : endMs - startMs,
      isCarriedOver: startMs <= attemptStartMs,
    }
  }
  const sourceIds = [...new Set(holds.map(({ sourceId }) => sourceId))]
  return {
    startTick: goTick,
    frameCount,
    reads: runs.map(({ startTick, frames: length, direction, held }, index) => {
      const previous = runs[index - 1]
      const isSameDirection = previous && getDirectionStep(previous.direction, AXIS_POSITIVE) === getDirectionStep(direction, AXIS_POSITIVE)
      const pressed = held.filter((action) => !previous?.held.includes(action))
      return { start: startTick - goTick, length, startTick, direction: isSameDirection ? undefined : direction, pressed }
    }),
    sources: sourceIds.map((sourceId) => ({ sourceId, bars: holds.filter((hold) => hold.sourceId === sourceId).map((hold) => getBar(hold)) })),
    hasPolledSource: holds.some(({ source }) => source === INPUT_EDGE_SOURCE.POLLED),
  }
}
