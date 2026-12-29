import { AXIS_POSITIVE, INPUT_EDGE_SOURCE, type Direction, type InputSourceHold } from '@/engine'
import { getDirectionStep } from '@/engine/implementations/2d/sequence/samples'
import type { SessionInputFrame } from '@/engine/loading/session-input'
import { FRAME_MILLISECONDS } from '@/features/controller/frame-clock'
import type { InputRuns } from '@/features/controller/input-recorder'
import { DEFAULT_FRAMES_PER_SECOND } from '@/features/training/constants'

export const PRESS_RECORDING_LIMIT_SECONDS = 1
export const PRESS_RECORDING_LIMIT_FRAMES = PRESS_RECORDING_LIMIT_SECONDS * DEFAULT_FRAMES_PER_SECOND

type RealFrame = { tick: number; endMs: number }

export type AttemptTimes = {
  frames: readonly RealFrame[]
  goTick: number
  endTick: number
  inputDelayFrames: number
  startMs: number
  closedMs: number
}

export type AttemptWindow = Pick<AttemptTimes, 'startMs' | 'closedMs'>

export type RecordedAttempt = {
  times: AttemptTimes
  holds: readonly InputSourceHold[]
}

type RecordedTiming = SessionInputFrame['timing']

type RawInputLog = {
  add: (tick: number, timing: RecordedTiming) => ReadonlyMap<number, RecordedAttempt>
  startAttempt: () => void
  openAttempt: (id: number, goTick: number, endTick: number) => RecordedAttempt
  hasOpenRecordings: () => boolean
}

type Recording = Omit<AttemptTimes, 'frames'> & { pressCutoffMs?: number }

function getStartMs({ endMs }: Pick<RealFrame, 'endMs'>): number {
  return endMs - FRAME_MILLISECONDS
}

export function getRecordingTicks({ endTick, inputDelayFrames }: Pick<AttemptTimes, 'endTick' | 'inputDelayFrames'>) {
  return { lastReadTick: endTick - inputDelayFrames, limitTick: endTick + PRESS_RECORDING_LIMIT_FRAMES }
}

function isInRecording({ startMs, endMs = Infinity }: InputSourceHold, recording: Pick<Recording, 'startMs' | 'pressCutoffMs'>): boolean {
  return endMs > recording.startMs && startMs <= (recording.pressCutoffMs ?? Infinity)
}

function clipHoldEnd(hold: InputSourceHold, maxEndMs = Infinity): InputSourceHold {
  return hold.endMs !== undefined && hold.endMs > maxEndMs ? { ...hold, endMs: undefined } : hold
}

export function createRawInputLog(inputDelayFrames: number): RawInputLog {
  let frames: RealFrame[] = []
  const holds: InputSourceHold[] = []
  const openHoldIndexes = new Map<string, number>()
  const openRecordings = new Map<number, Recording>()

  const addHolds = (timing: RecordedTiming): InputSourceHold[] => {
    const changed: InputSourceHold[] = []
    for (const hold of timing?.sourceHolds ?? []) {
      const id = `${hold.sourceId}:${hold.startMs}`
      const openIndex = openHoldIndexes.get(id)
      if (openIndex === undefined) {
        // A tap and the next press can share a rounded timestamp.
        if (hold.endMs === undefined) openHoldIndexes.set(id, holds.length)
        holds.push(hold)
        changed.push(hold)
      } else if (hold.endMs !== undefined) {
        openHoldIndexes.delete(id)
        holds[openIndex] = hold
        changed.push(hold)
      }
    }
    return changed
  }

  const capture = ({ pressCutoffMs, ...times }: Recording): RecordedAttempt & { isClosed: boolean } => {
    const { goTick, endTick, startMs } = times
    const { limitTick } = getRecordingTicks(times)
    const attemptHolds = holds.filter((hold) => isInRecording(hold, { startMs, pressCutoffMs }))
    const releases = attemptHolds.filter((hold) => hold.startMs > startMs).map(({ endMs = Infinity }) => endMs)
    const lastReleaseMs = Math.max(0, ...releases)
    const taken = frames.filter(({ tick }) => tick >= goTick && tick <= limitTick)
    const closeIndex = taken.findIndex(({ tick, endMs }) => tick === limitTick || (tick >= endTick && endMs >= lastReleaseMs))
    const recordedFrames = closeIndex < 0 ? taken : taken.slice(0, closeIndex + 1)
    const recordedEndMs = recordedFrames.at(-1)?.endMs
    return {
      times: { ...times, frames: recordedFrames },
      holds: attemptHolds.map((hold) => clipHoldEnd(hold, recordedEndMs)),
      isClosed: closeIndex >= 0 || releases.length === 0,
    }
  }

  return {
    add(tick, timing) {
      if (timing) frames.push({ tick, endMs: timing.sampledAtMs })
      const changed = addHolds(timing)
      const updates = new Map<number, RecordedAttempt>()
      for (const [id, recording] of openRecordings) {
        const isAtLimit = tick >= getRecordingTicks(recording).limitTick
        if (!isAtLimit && !changed.some((hold) => isInRecording(hold, recording))) continue
        const { isClosed, ...recorded } = capture(recording)
        updates.set(id, recorded)
        if (isAtLimit || (isClosed && recording.pressCutoffMs !== undefined)) openRecordings.delete(id)
      }
      return updates
    },
    startAttempt() {
      for (const [id, recording] of openRecordings) {
        if (recording.pressCutoffMs !== undefined) continue
        const closing = { ...recording, pressCutoffMs: frames.at(-1)?.endMs ?? recording.closedMs }
        if (capture(closing).isClosed) openRecordings.delete(id)
        else openRecordings.set(id, closing)
      }
    },
    openAttempt(id, goTick, endTick) {
      const { lastReadTick } = getRecordingTicks({ endTick, inputDelayFrames })
      const attemptFrames = frames.filter(({ tick }) => tick >= goTick && tick <= endTick)
      const [first] = attemptFrames
      const last = attemptFrames.at(-1) ?? frames.at(-1)
      const lastRead = attemptFrames.filter(({ tick }) => tick <= lastReadTick).at(-1)
      const closedMs = (lastRead ?? last)?.endMs ?? 0
      const recording: Recording = { goTick, endTick, inputDelayFrames, startMs: first ? getStartMs(first) : closedMs, closedMs }
      const { times, holds: attemptHolds } = capture(recording)
      openRecordings.set(id, recording)
      // Input delay can make attempt windows overlap.
      const firstNeededTick = Math.min(lastReadTick + 1, ...[...openRecordings.values()].map((open) => open.goTick))
      frames = frames.filter(({ tick }) => tick >= firstNeededTick)
      return { times, holds: attemptHolds }
    },
    hasOpenRecordings: () => openRecordings.size > 0,
  }
}

export function beganDuring({ startMs }: InputSourceHold, attempt: AttemptWindow): boolean {
  return startMs > attempt.startMs && startMs <= attempt.closedMs
}

type TimelineSpan = { start: number; length: number }

export type TimelineBar = TimelineSpan & {
  afterLength: number
  durationMs?: number
  isCarriedOver: boolean
  isHeldPastLimit: boolean
}

export type RawInputTimeline = {
  startTick: number
  frameCount: number
  moveFrameCount: number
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
  const moveFrameCount = endTick - goTick + 1
  const { lastReadTick, limitTick } = getRecordingTicks(attempt)
  const cutoff = lastReadTick - goTick + 1 + shiftFrames
  const lastFrameTick = frames.at(-1)?.tick ?? endTick
  const openPressEnd = Math.max(moveFrameCount, lastFrameTick - goTick + 1 + shiftFrames)

  const getPosition = (timeMs: number): number | undefined => {
    const frame = frames.find(({ endMs }) => timeMs <= endMs)
    if (!frame) return undefined
    // Rounding can push a boundary past one frame.
    const progress = Math.min(1, Math.max(0, timeMs - getStartMs(frame)) / FRAME_MILLISECONDS)
    return frame.tick - goTick + progress + shiftFrames
  }

  const isOnBoundary = (timeMs: number): boolean => frames.some(({ endMs }) => endMs === timeMs)

  // A press on the boundary belongs to the closing frame.
  const getStart = (timeMs: number): number => {
    const position = getPosition(timeMs)
    if (position === undefined) return Infinity
    return isOnBoundary(timeMs) ? Math.max(0, position - 1) : position
  }

  // The poll that detects release already reads the button as up.
  const getReleaseEnd = ({ source, startMs }: InputSourceHold, endMs: number): number | undefined => {
    const position = getPosition(endMs)
    if (position === undefined || source !== INPUT_EDGE_SOURCE.POLLED || !isOnBoundary(endMs)) return position
    return Math.max(getStart(startMs), position - 1)
  }

  const holds = allHolds.filter(({ startMs, endMs = Infinity }) => endMs > attemptStartMs && Number.isFinite(getStart(startMs)))

  const isCarriedOver = ({ startMs }: InputSourceHold): boolean => startMs <= attemptStartMs

  const getMeasuredEnd = (hold: InputSourceHold): number | undefined => {
    if (hold.endMs !== undefined) return getReleaseEnd(hold, hold.endMs)
    return isCarriedOver(hold) ? undefined : openPressEnd
  }

  const lastRun = runs.at(-1)
  const readEnd = lastRun ? lastRun.startTick - goTick + lastRun.frames : 0
  const frameCount = Math.max(moveFrameCount, readEnd, ...holds.map((hold) => Math.ceil(getMeasuredEnd(hold) ?? 0)))

  const getBar = (hold: InputSourceHold): TimelineBar => {
    const { startMs, endMs } = hold
    const start = getStart(startMs)
    const end = getMeasuredEnd(hold) ?? frameCount
    return {
      start,
      length: end - start,
      afterLength: Math.max(0, end - Math.max(start, cutoff)),
      durationMs: endMs === undefined ? undefined : endMs - startMs,
      isCarriedOver: isCarriedOver(hold),
      isHeldPastLimit: endMs === undefined && lastFrameTick >= limitTick && start < moveFrameCount && !isCarriedOver(hold),
    }
  }

  const sourceIds = [...new Set(holds.map(({ sourceId }) => sourceId))]
  return {
    startTick: goTick,
    frameCount,
    moveFrameCount,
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
