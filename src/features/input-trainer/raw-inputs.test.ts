import { describe, expect, it } from 'vitest'
import { AXIS_POSITIVE, INPUT_EDGE_SOURCE, type InputSourceHold } from '@/engine'
import { FRAME_MILLISECONDS } from '@/features/controller/frame-clock'
import type { InputRuns } from '@/features/controller/input-recorder'
import { beganDuring, createRawInputLog, getRawInputTimeline, PRESS_RECORDING_LIMIT_FRAMES, type RecordedAttempt } from './raw-inputs'

const NEUTRAL = { direction: {}, held: [] }
const GAMEPAD_SOURCE_ID = 'button-2'

function hold(sourceId: string, start: number, end?: number): InputSourceHold {
  return { sourceId, inputs: [], source: INPUT_EDGE_SOURCE.EVENT, startMs: start * FRAME_MILLISECONDS, endMs: end === undefined ? undefined : end * FRAME_MILLISECONDS }
}

function polledHold(sourceId: string, start: number, end?: number): InputSourceHold {
  return { ...hold(sourceId, start, end), source: INPUT_EDGE_SOURCE.POLLED }
}

function getFrameTiming(holds: readonly InputSourceHold[], tick: number) {
  const sampledAtMs = (tick + 1) * FRAME_MILLISECONDS
  const sourceHolds = holds
    .filter(({ startMs, endMs = Infinity }) => startMs <= sampledAtMs && endMs > sampledAtMs - FRAME_MILLISECONDS)
    .map((entry) => ({ ...entry, endMs: entry.endMs !== undefined && entry.endMs <= sampledAtMs ? entry.endMs : undefined }))
  return { sampledAtMs, edges: [], sourceHolds }
}

function record(holds: readonly InputSourceHold[], frames: number, inputDelayFrames = 0) {
  const log = createRawInputLog(inputDelayFrames)
  for (let tick = 0; tick < frames; tick += 1) log.add(tick, getFrameTiming(holds, tick))
  return log
}

type TimelineOptions = { runs?: InputRuns; addsInputDelay?: boolean }

function drawTimeline({ times, holds }: RecordedAttempt, { runs, addsInputDelay = false }: TimelineOptions = {}) {
  const { goTick, endTick } = times
  return getRawInputTimeline({ attempt: times, holds, runs: runs ?? [{ ...NEUTRAL, startTick: goTick, frames: endTick - goTick + 1 }], addsInputDelay })
}

function getTimeline(log: ReturnType<typeof record>, goTick: number, endTick: number, options?: TimelineOptions) {
  return drawTimeline(log.openAttempt(0, goTick, endTick), options)
}

describe('raw inputs', () => {
  it('places each key where it was pressed and let go', () => {
    const { frameCount, moveFrameCount, sources } = getTimeline(record([hold('KeyS', 0.5, 2.25), hold('KeyD', 1.5)], 4), 0, 3)
    expect(frameCount).toBe(4)
    expect(moveFrameCount).toBe(4)
    expect(sources.map(({ sourceId }) => sourceId)).toEqual(['KeyS', 'KeyD'])
    const [down, forward] = sources.map(({ bars }) => bars[0]!)
    expect(down!.start).toBeCloseTo(0.5)
    expect(down!.length).toBeCloseTo(1.75)
    expect(down!.afterLength).toBe(0)
    expect(down!.durationMs).toBeCloseTo(1.75 * FRAME_MILLISECONDS)
    expect(forward!.start).toBeCloseTo(1.5)
    expect(forward!.length).toBeCloseTo(2.5)
    expect(forward!.afterLength).toBe(0)
    expect(forward!.durationMs, 'still held').toBeUndefined()
    expect(forward!.isHeldPastLimit).toBe(false)
    expect([down, forward].map((bar) => bar!.isCarriedOver)).toEqual([false, false])
  })

  it('shows presses when they were made, or on the frame where the game read them', () => {
    const getStart = (addsInputDelay: boolean) => {
      const { sources, reads } = getTimeline(record([hold('KeyT', 4.5, 6.5)], 9, 2), 2, 7, {
        runs: [{ ...NEUTRAL, startTick: 2, frames: 4 }, { ...NEUTRAL, held: ['LP'], startTick: 6, frames: 2 }],
        addsInputDelay,
      })
      return [sources[0]?.bars[0]?.start, reads[1]?.start]
    }
    expect(getStart(false)).toEqual([expect.closeTo(2.5), 4])
    expect(getStart(true)).toEqual([expect.closeTo(4.5), 4])
  })

  it('draws a press held after the move to its full length and marks the part after the move', () => {
    const { frameCount, moveFrameCount, sources } = getTimeline(record([hold('KeyT', 2.5, 7.5)], 9), 0, 3)
    expect(moveFrameCount).toBe(4)
    expect(frameCount).toBe(8)
    const bar = sources[0]?.bars[0]
    expect(bar?.start).toBeCloseTo(2.5)
    expect(bar?.length).toBeCloseTo(5)
    expect(bar?.afterLength).toBeCloseTo(3.5)
    expect(bar?.durationMs).toBeCloseTo(5 * FRAME_MILLISECONDS)
    expect(bar?.isHeldPastLimit).toBe(false)
  })

  it('adds no column for a release on a frame boundary', () => {
    // Rounded frame lengths can exceed one frame here.
    const goTick = 60
    const releases = Array.from({ length: 30 }, (_, index) => index + 5)
    const frameCounts = releases.map((end) => getTimeline(record([hold('KeyT', goTick + 2.5, goTick + end)], goTick + end + 1), goTick, goTick + 3).frameCount)
    expect(frameCounts).toEqual(releases)
  })

  it('keeps the same active and post-move lengths when shifting by input delay', () => {
    const getBar = (addsInputDelay: boolean) => getTimeline(record([hold('KeyT', 5.5, 10.5)], 12, 2), 0, 7, { addsInputDelay })
    const raw = getBar(false)
    const delayed = getBar(true)
    expect([raw.frameCount, delayed.frameCount]).toEqual([11, 13])
    expect([raw.sources[0]?.bars[0]?.start, delayed.sources[0]?.bars[0]?.start]).toEqual([expect.closeTo(5.5), expect.closeTo(7.5)])
    expect([raw.sources[0]?.bars[0]?.length, delayed.sources[0]?.bars[0]?.length]).toEqual([expect.closeTo(5), expect.closeTo(5)])
    expect([raw.sources[0]?.bars[0]?.afterLength, delayed.sources[0]?.bars[0]?.afterLength]).toEqual([expect.closeTo(4.5), expect.closeTo(4.5)])
  })

  it('records a release on the last allowed frame and stops at the limit one frame later', () => {
    const moveTick = 3
    const limitTick = moveTick + PRESS_RECORDING_LIMIT_FRAMES
    const releaseAt = (releaseFrame: number) => getTimeline(record([hold('KeyT', 2.5, releaseFrame)], limitTick + 3), 0, moveTick)
    const onLastAllowedFrame = releaseAt(limitTick + 0.5)
    const allowedBar = onLastAllowedFrame.sources[0]?.bars[0]
    expect(allowedBar?.isHeldPastLimit).toBe(false)
    expect(allowedBar?.durationMs).toBeCloseTo((PRESS_RECORDING_LIMIT_FRAMES + 1) * FRAME_MILLISECONDS)
    expect(allowedBar?.length).toBeCloseTo(PRESS_RECORDING_LIMIT_FRAMES + 1)

    const oneFrameLater = releaseAt(limitTick + 1.5)
    const limitedBar = oneFrameLater.sources[0]?.bars[0]
    expect(limitedBar?.isHeldPastLimit).toBe(true)
    expect(limitedBar?.durationMs).toBeUndefined()
    expect(limitedBar?.afterLength).toBeCloseTo(PRESS_RECORDING_LIMIT_FRAMES)
    expect(oneFrameLater.frameCount).toBe(limitTick + 1)
  })

  it('closes a recording once the next attempt starts and its presses are released, even across overlapping attempts', () => {
    const firstId = 0
    const secondId = 1
    const firstMoveTick = 3
    const secondGoTick = 6
    const secondMoveTick = 7
    const firstHold = hold('KeyT', 2.5, 10.5)
    const secondHold = hold('KeyY', 7.5, 9.5)
    const holds = [firstHold, secondHold]
    const log = record(holds, firstMoveTick + 1)
    let first = log.openAttempt(firstId, 0, firstMoveTick)
    expect(log.hasOpenRecordings()).toBe(true)
    expect(first.holds[0]?.endMs).toBeUndefined()

    for (let tick = firstMoveTick + 1; tick <= secondMoveTick; tick += 1) {
      if (tick === secondGoTick) log.startAttempt()
      first = log.add(tick, getFrameTiming(holds, tick)).get(firstId) ?? first
    }
    let second = log.openAttempt(secondId, secondGoTick, secondMoveTick)
    expect(log.hasOpenRecordings()).toBe(true)

    for (let tick = secondMoveTick + 1; tick <= 11; tick += 1) {
      const updates = log.add(tick, getFrameTiming(holds, tick))
      first = updates.get(firstId) ?? first
      second = updates.get(secondId) ?? second
    }
    log.startAttempt()
    expect(log.hasOpenRecordings()).toBe(false)
    expect(first.holds.map(({ sourceId }) => sourceId), 'without a press of the next attempt').toEqual([firstHold.sourceId])
    const firstBar = drawTimeline(first).sources[0]?.bars[0]
    expect(firstBar?.length).toBeCloseTo(8)
    expect(firstBar?.durationMs).toBeCloseTo(8 * FRAME_MILLISECONDS)
    const secondTimeline = drawTimeline(second)
    expect(secondTimeline.sources.find(({ sourceId }) => sourceId === firstHold.sourceId)?.bars[0]?.isCarriedOver).toBe(true)
    expect(secondTimeline.sources.find(({ sourceId }) => sourceId === secondHold.sourceId)?.bars[0]?.length).toBeCloseTo(2)
  })

  it('gives every frame of a long wait its own column', () => {
    const { frameCount, sources } = getTimeline(record([hold('KeyS', 20.5, 21.5)], 22), 0, 21)
    expect(frameCount).toBe(22)
    expect(sources[0]?.bars[0]?.start).toBeCloseTo(20.5)
  })

  it('starts a key held since before the attempt on the first frame where the game can read it', () => {
    const getBars = (addsInputDelay: boolean) => {
      const log = record([hold('KeyS', 1.5, 6.5), hold('KeyT', 2.2, 3.5)], 10, 2)
      return getTimeline(log, 4, 9, { addsInputDelay }).sources.map(({ sourceId, bars }) => [sourceId, bars[0]?.start, bars[0]?.length])
    }
    expect(getBars(false)).toEqual([['KeyS', 0, expect.closeTo(2.5)]])
    expect(getBars(true)).toEqual([['KeyS', 2, expect.closeTo(2.5)]])
  })

  it('leaves out keys from before the attempt, unless they were still held', () => {
    const log = record([hold('KeyS', 0.5), hold('KeyT', 1.2, 1.6)], 10)
    log.openAttempt(0, 0, 4)
    expect(getTimeline(log, 5, 9).sources).toEqual([{
      sourceId: 'KeyS',
      bars: [{ start: 0, length: 5, afterLength: 0, durationMs: undefined, isCarriedOver: true, isHeldPastLimit: false }],
    }])
  })

  it('shows only what is new on each read', () => {
    const right = { horizontal: AXIS_POSITIVE } as const
    const { reads } = getTimeline(record([], 3), 0, 2, { runs: [
      { direction: right, held: [], startTick: 0, frames: 1 },
      { direction: right, held: ['LP'], startTick: 1, frames: 1 },
      { direction: right, held: ['LP', 'MP'], startTick: 2, frames: 1 },
    ] })
    expect(reads.map(({ direction, pressed }) => ({ direction, pressed }))).toEqual([
      { direction: right, pressed: [] }, { direction: undefined, pressed: ['LP'] }, { direction: undefined, pressed: ['MP'] },
    ])
  })

  it('has a column for every frame of an input that the game read after the last release', () => {
    const { frameCount, moveFrameCount } = getTimeline(record([hold('KeyT', 1.5, 3.5)], 6, 2), 0, 3, { runs: [
      { ...NEUTRAL, startTick: 0, frames: 3 },
      { direction: {}, held: ['LP'], startTick: 3, frames: 3 },
    ] })
    expect([moveFrameCount, frameCount]).toEqual([4, 6])
  })

  it('keeps a press made on the last moment of a frame in that frame', () => {
    expect(getTimeline(record([hold('KeyT', 4)], 4), 0, 3).sources[0]?.bars[0]).toMatchObject({ start: 3, length: 1 })
    expect(getTimeline(record([hold('KeyT', 6)], 8, 2), 0, 7, { addsInputDelay: true }).sources[0]?.bars[0]?.start).toBe(7)
  })

  it('ends the attempt with its move, not with the verdict', () => {
    const log = record([hold('KeyT', 1.5, 1.8), hold('KeyY', 5.5, 5.8)], 8)
    const { times, holds } = log.openAttempt(0, 0, 3)
    expect(times.closedMs).toBe(4 * FRAME_MILLISECONDS)
    expect(holds.filter((entry) => beganDuring(entry, times)).map(({ sourceId }) => sourceId)).toEqual(['KeyT'])
  })

  it('closes the attempt at the last input that the game read', () => {
    const { times } = record([hold('KeyT', 5.5, 5.8), hold('KeyY', 6.5, 6.8)], 8, 2).openAttempt(0, 0, 7)
    expect(times.closedMs).toBe(6 * FRAME_MILLISECONDS)
    expect([hold('KeyT', 5.5), hold('KeyY', 6.5)].map((entry) => beganDuring(entry, times))).toEqual([true, false])
  })

  it('marks a whole press made after the move as after it, and never as held past the limit', () => {
    const moveTick = 3
    const limitTick = moveTick + PRESS_RECORDING_LIMIT_FRAMES
    const recordPress = (press: InputSourceHold) => {
      const holds = [hold('KeyT', 2.5, 4.5), press]
      const log = record(holds, moveTick + 1)
      let attempt = log.openAttempt(0, 0, moveTick)
      for (let tick = moveTick + 1; log.hasOpenRecordings(); tick += 1) attempt = log.add(tick, getFrameTiming(holds, tick)).get(0) ?? attempt
      return { attempt, bar: drawTimeline(attempt).sources.find(({ sourceId }) => sourceId === press.sourceId)?.bars[0] }
    }
    const { attempt, bar } = recordPress(hold('KeyY', 7.5, 10.5))
    expect(bar).toMatchObject({ start: expect.closeTo(7.5), length: expect.closeTo(3), afterLength: expect.closeTo(3), isHeldPastLimit: false })
    expect(attempt.holds.filter((entry) => beganDuring(entry, attempt.times)).map(({ sourceId }) => sourceId), 'stays out of the averages').toEqual(['KeyT'])

    const heldAtLimit = recordPress(hold('KeyY', limitTick - 5.5)).bar
    expect(heldAtLimit).toMatchObject({ isHeldPastLimit: false, durationMs: undefined })
    expect(recordPress(hold('KeyY', limitTick + 1.5)).bar, 'after the limit').toBeUndefined()
  })

  it('draws a pad press for as many frames as the game read it', () => {
    const getDrawn = (start: number, end: number) => {
      const { frameCount, sources } = getTimeline(record([polledHold(GAMEPAD_SOURCE_ID, start, end)], 12), 2, 5)
      const { start: drawnStart, length, afterLength } = sources[0]!.bars[0]!
      return { frameCount, start: drawnStart, length, afterLength }
    }
    expect(getDrawn(6, 11), '5 frames').toEqual({ frameCount: 8, start: 3, length: 5, afterLength: 4 })
    expect(getDrawn(6, 7), 'a tap on the frame of the move').toEqual({ frameCount: 4, start: 3, length: 1, afterLength: 0 })
    expect(getDrawn(1, 5), 'held since before the attempt').toEqual({ frameCount: 4, start: 0, length: 2, afterLength: 0 })
    expect(getDrawn(3.5, 4), 'let go before the game read it').toMatchObject({ length: 0, afterLength: 0 })
  })

  it('records the release of a press made after the last frame that the game read', () => {
    const holds = [hold('KeyT', 6.5, 12.25)]
    const log = record(holds, 8, 2)
    let attempt = log.openAttempt(0, 0, 7)
    expect(log.hasOpenRecordings()).toBe(true)
    for (let tick = 8; tick <= 12; tick += 1) attempt = log.add(tick, getFrameTiming(holds, tick)).get(0) ?? attempt
    log.startAttempt()
    expect(log.hasOpenRecordings()).toBe(false)
    const { frameCount, sources } = drawTimeline(attempt)
    expect(frameCount).toBe(13)
    expect(sources[0]?.bars[0]).toMatchObject({ length: expect.closeTo(5.75), afterLength: expect.closeTo(5.75), durationMs: expect.closeTo(5.75 * FRAME_MILLISECONDS), isHeldPastLimit: false })
  })

  it('marks a press made after the last frame that the game read when it is held past the limit', () => {
    const holds = [hold('KeyT', 6.5)]
    const log = record(holds, 8, 2)
    let attempt = log.openAttempt(0, 0, 7)
    for (let tick = 8; log.hasOpenRecordings(); tick += 1) attempt = log.add(tick, getFrameTiming(holds, tick)).get(0) ?? attempt
    expect(drawTimeline(attempt).sources[0]?.bars[0]?.isHeldPastLimit).toBe(true)
  })

  it('counts the limit from the frame of the move, however long the input delay is', () => {
    const inputDelayFrames = 60
    const endTick = 70
    const getAttempt = (release: number) => {
      const holds = [hold('KeyT', 5.5, release)]
      const log = record(holds, endTick + 1, inputDelayFrames)
      let attempt = log.openAttempt(0, 0, endTick)
      expect(log.hasOpenRecordings()).toBe(true)
      for (let tick = endTick + 1; log.hasOpenRecordings(); tick += 1) attempt = log.add(tick, getFrameTiming(holds, tick)).get(0) ?? attempt
      return drawTimeline(attempt).sources[0]?.bars[0]
    }
    expect(getAttempt(endTick + 1.5)).toMatchObject({ isHeldPastLimit: false, durationMs: expect.closeTo((endTick - 4) * FRAME_MILLISECONDS) })
    expect(getAttempt(endTick + PRESS_RECORDING_LIMIT_FRAMES + 0.5)?.isHeldPastLimit).toBe(false)
    expect(getAttempt(endTick + PRESS_RECORDING_LIMIT_FRAMES + 1.5)?.isHeldPastLimit).toBe(true)
  })

  it('keeps two presses of a key that have the same rounded time', () => {
    const holds = [hold('KeyT', 1, 1), hold('KeyT', 1, 5.5)]
    const log = createRawInputLog(0)
    const step = (tick: number, sourceHolds: InputSourceHold[]) => log.add(tick, { sampledAtMs: (tick + 1) * FRAME_MILLISECONDS, edges: [], sourceHolds })
    const open = { ...holds[1]!, endMs: undefined }
    step(0, [holds[0]!, open])
    for (let tick = 1; tick <= 3; tick += 1) step(tick, [open])
    expect(log.openAttempt(0, 0, 3).holds).toEqual([holds[0], open])
    step(4, [open])
    expect(step(5, [holds[1]!]).get(0)?.holds).toEqual(holds)
  })

  it('updates an open recording only when a press starts or ends', () => {
    const holds = [hold('KeyS', -1, 5.5), hold('KeyT', 2.5, 10.5), hold('KeyX', 6.5, 8.5)]
    const log = record(holds, 4)
    log.openAttempt(0, 0, 3)
    const updatedTicks = Array.from({ length: 7 }, (_, index) => index + 4).filter((tick) => log.add(tick, getFrameTiming(holds, tick)).has(0))
    expect(updatedTicks).toEqual([5, 6, 8, 10])
  })

  it('tells when a pad was the source', () => {
    const log = record([polledHold(GAMEPAD_SOURCE_ID, 0.5)], 2)
    expect(getTimeline(log, 0, 1).hasPolledSource).toBe(true)
  })
})
