import { describe, expect, it } from 'vitest'
import { INPUT_EDGE_KIND, INPUT_EDGE_SOURCE, type InputSourceHold } from '@/engine'
import { getPresses, getPressStats } from './press-stats'

const LP = [{ input: 'LP', inputKind: INPUT_EDGE_KIND.BUTTON }]
const DOWN = [{ input: 'down', inputKind: INPUT_EDGE_KIND.CONTROL }]

function hold(sourceId: string, inputs: InputSourceHold['inputs'], startMs: number, endMs?: number): InputSourceHold {
  return { sourceId, inputs, source: INPUT_EDGE_SOURCE.EVENT, startMs, endMs }
}

describe('press stats', () => {
  it('counts the finished presses that began during an attempt', () => {
    const attempt = { frames: [], goTick: 0, endTick: 0, inputDelayFrames: 0, startMs: 10, closedMs: 60 }
    const holds = [hold('KeyS', DOWN, 5, 40), hold('KeyT', LP, 20, 70), hold('KeyT', LP, 50), hold('KeyT', LP, 80, 90)]
    expect(getPresses(holds, [attempt])).toEqual([{ sourceId: 'KeyT', inputs: LP, durationMs: 50 }])
  })

  it('measures each key, and buttons apart from directions', () => {
    const press = (sourceId: string, inputs: typeof LP | typeof DOWN, durationMs: number) => ({ sourceId, inputs, durationMs })
    const stats = getPressStats([press('KeyS', DOWN, 30), press('KeyT', LP, 40), press('KeyT', LP, 60), press('Space', LP, 80)])
    expect(stats).toEqual([
      { kind: INPUT_EDGE_KIND.BUTTON, total: { count: 3, averageMs: 60, shortestMs: 40, longestMs: 80 }, sources: [
        { sourceId: 'KeyT', inputs: LP, count: 2, averageMs: 50, shortestMs: 40, longestMs: 60 },
        { sourceId: 'Space', inputs: LP, count: 1, averageMs: 80, shortestMs: 80, longestMs: 80 },
      ] },
      { kind: INPUT_EDGE_KIND.CONTROL, total: { count: 1, averageMs: 30, shortestMs: 30, longestMs: 30 }, sources: [
        { sourceId: 'KeyS', inputs: DOWN, count: 1, averageMs: 30, shortestMs: 30, longestMs: 30 },
      ] },
    ])
    expect(getPressStats([])).toEqual([])
  })
})
