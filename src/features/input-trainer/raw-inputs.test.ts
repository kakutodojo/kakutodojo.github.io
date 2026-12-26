import { describe, expect, it } from 'vitest'
import { AXIS_POSITIVE, INPUT_EDGE_SOURCE, type InputSourceHold } from '@/engine'
import { FRAME_MILLISECONDS } from '@/features/controller/frame-clock'
import type { InputRuns } from '@/features/controller/input-recorder'
import { beganDuring, createRawInputLog, getRawInputTimeline } from './raw-inputs'

const NEUTRAL = { direction: {}, held: [] }

function hold(sourceId: string, start: number, end?: number): InputSourceHold {
  return { sourceId, inputs: [], source: INPUT_EDGE_SOURCE.EVENT, startMs: start * FRAME_MILLISECONDS, endMs: end === undefined ? undefined : end * FRAME_MILLISECONDS }
}

function record(holds: readonly InputSourceHold[], frames: number, inputDelayFrames = 0) {
  const log = createRawInputLog(inputDelayFrames)
  for (let tick = 0; tick < frames; tick += 1) {
    const sampledAtMs = (tick + 1) * FRAME_MILLISECONDS
    const sourceHolds = holds
      .filter(({ startMs, endMs = Infinity }) => startMs <= sampledAtMs && endMs > sampledAtMs - FRAME_MILLISECONDS)
      .map((entry) => ({ ...entry, endMs: entry.endMs !== undefined && entry.endMs <= sampledAtMs ? entry.endMs : undefined }))
    log.add(tick, { sampledAtMs, edges: [], sourceHolds })
  }
  return log
}

function getTimeline(log: ReturnType<typeof record>, goTick: number, endTick: number, { runs = [{ ...NEUTRAL, startTick: goTick, frames: endTick - goTick + 1 }], addsInputDelay = false }: { runs?: InputRuns; addsInputDelay?: boolean } = {}) {
  return getRawInputTimeline({ attempt: log.takeAttempt(goTick, endTick), holds: log.getHolds(), runs, addsInputDelay })
}

describe('raw inputs', () => {
  it('places each key where it was pressed and let go', () => {
    const { frameCount, sources } = getTimeline(record([hold('KeyS', 0.5, 2.25), hold('KeyD', 1.5)], 4), 0, 3)
    expect(frameCount).toBe(4)
    expect(sources.map(({ sourceId }) => sourceId)).toEqual(['KeyS', 'KeyD'])
    const [down, forward] = sources.map(({ bars }) => bars[0]!)
    expect(down!.start).toBeCloseTo(0.5)
    expect(down!.length).toBeCloseTo(1.75)
    expect(down!.durationMs).toBeCloseTo(1.75 * FRAME_MILLISECONDS)
    expect(forward!.start).toBeCloseTo(1.5)
    expect(forward!.length).toBeCloseTo(2.5)
    expect(forward!.durationMs, 'still held').toBeUndefined()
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

  it('keeps the length of a key that was let go after the attempt', () => {
    const { sources } = getTimeline(record([hold('KeyT', 2.5, 6.5)], 8), 0, 3)
    expect(sources[0]?.bars[0]?.length).toBeCloseTo(1.5)
    expect(sources[0]?.bars[0]?.durationMs).toBeCloseTo(4 * FRAME_MILLISECONDS)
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
    log.takeAttempt(0, 4)
    expect(getTimeline(log, 5, 9).sources).toEqual([{ sourceId: 'KeyS', bars: [{ start: 0, length: 5, durationMs: undefined, isCarriedOver: true }] }])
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

  it('keeps a press made on the last moment of a frame in that frame', () => {
    expect(getTimeline(record([hold('KeyT', 4)], 4), 0, 3).sources[0]?.bars[0]).toMatchObject({ start: 3, length: 1 })
    expect(getTimeline(record([hold('KeyT', 6)], 8, 2), 0, 7, { addsInputDelay: true }).sources[0]?.bars[0]?.start).toBe(7)
  })

  it('ends the attempt with its move, not with the verdict', () => {
    const log = record([hold('KeyT', 1.5, 1.8), hold('KeyY', 5.5, 5.8)], 8)
    const attempt = log.takeAttempt(0, 3)
    expect(attempt.closedMs).toBe(4 * FRAME_MILLISECONDS)
    expect(log.getHolds().filter((entry) => beganDuring(entry, attempt)).map(({ sourceId }) => sourceId)).toEqual(['KeyT'])
  })

  it('closes the attempt at the last input that the game read', () => {
    const attempt = record([hold('KeyT', 5.5, 5.8), hold('KeyY', 6.5, 6.8)], 8, 2).takeAttempt(0, 7)
    expect(attempt.closedMs).toBe(6 * FRAME_MILLISECONDS)
    expect([hold('KeyT', 5.5), hold('KeyY', 6.5)].map((entry) => beganDuring(entry, attempt))).toEqual([true, false])
  })

  it('leaves out a press that the game would read after the attempt', () => {
    const getSources = (addsInputDelay: boolean) => getTimeline(record([hold('KeyT', 8)], 8, 2), 0, 7, { addsInputDelay }).sources.map(({ sourceId }) => sourceId)
    expect(getSources(false)).toEqual(['KeyT'])
    expect(getSources(true)).toEqual([])
  })

  it('tells when a pad was the source', () => {
    const log = record([{ ...hold('button-2', 0.5), source: INPUT_EDGE_SOURCE.POLLED }], 2)
    expect(getTimeline(log, 0, 1).hasPolledSource).toBe(true)
  })
})
