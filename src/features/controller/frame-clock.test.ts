import { describe, expect, it } from 'vitest'
import { createFrameClock, FRAME_MILLISECONDS } from './frame-clock'

describe('createFrameClock', () => {
  it('gives one frame per refresh of a 60 Hz display, even with jitter', () => {
    const clock = createFrameClock()
    const jitter = [0, 3, -3, 2, -4, 4, 0]
    expect(jitter.map((offset, index) => clock.advance(1000 + index * FRAME_MILLISECONDS + offset).length)).toEqual([1, 1, 1, 1, 1, 1, 1])
  })

  it('keeps 60 frames per second on a faster display', () => {
    const clock = createFrameClock()
    clock.advance(0)
    const frames = Array.from({ length: 144 }, (_, index) => clock.advance((index + 1) * 1000 / 144).length)
    expect(frames.reduce((total, count) => total + count, 0)).toBe(60)
  })

  it('catches up after a slow frame with evenly spaced frames', () => {
    const clock = createFrameClock()
    const [first = 0] = clock.advance(1000)
    const boundaries = clock.advance(1000 + 4 * FRAME_MILLISECONDS)
    expect(boundaries).toHaveLength(4)
    for (const [index, boundary] of boundaries.entries()) expect(boundary).toBeCloseTo(first + (index + 1) * FRAME_MILLISECONDS)
  })

  it('never plans a frame before a poll that already happened', () => {
    const clock = createFrameClock()
    let lastPoll = -Infinity
    for (let nowMs = 0; nowMs < 1000; nowMs += 1000 / 144) {
      const pollMs = clock.advance(nowMs).at(-1) ?? nowMs
      expect(pollMs).toBeGreaterThan(lastPoll)
      expect(pollMs).toBeLessThanOrEqual(nowMs)
      lastPoll = pollMs
    }
  })

  it('skips a long stall, such as a hidden tab', () => {
    const clock = createFrameClock()
    clock.advance(1000)
    expect(clock.advance(60_000)).toHaveLength(1)
  })

  it('resumes at normal speed after a medium stall', () => {
    const clock = createFrameClock()
    clock.advance(0)
    expect(clock.advance(500)).toHaveLength(1)
    expect(clock.advance(500 + FRAME_MILLISECONDS)).toHaveLength(1)
  })
})
