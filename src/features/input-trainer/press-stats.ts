import { INPUT_EDGE_KIND, type InputSourceHold } from '@/engine'
import { beganDuring, type AttemptTimes } from './raw-inputs'

export type KeyPress = Pick<InputSourceHold, 'sourceId' | 'inputs'> & { durationMs: number }

export function getPresses(holds: readonly InputSourceHold[], attempts: readonly AttemptTimes[]): KeyPress[] {
  return holds.flatMap((hold) => {
    const { sourceId, inputs, startMs, endMs } = hold
    return endMs !== undefined && attempts.some((attempt) => beganDuring(hold, attempt)) ? [{ sourceId, inputs, durationMs: endMs - startMs }] : []
  })
}

export type LengthStats = { count: number; averageMs: number; shortestMs: number; longestMs: number }

type PressStatsGroup = {
  kind: typeof INPUT_EDGE_KIND[keyof typeof INPUT_EDGE_KIND]
  total: LengthStats
  sources: readonly (LengthStats & Pick<KeyPress, 'sourceId' | 'inputs'>)[]
}

export function measureLengths(lengths: readonly number[]): LengthStats {
  return {
    count: lengths.length,
    averageMs: lengths.reduce((total, length) => total + length, 0) / lengths.length,
    shortestMs: Math.min(...lengths),
    longestMs: Math.max(...lengths),
  }
}

function measurePresses(presses: readonly KeyPress[]): LengthStats {
  return measureLengths(presses.map(({ durationMs }) => durationMs))
}

export function getPressStats(presses: readonly KeyPress[]): PressStatsGroup[] {
  return [INPUT_EDGE_KIND.BUTTON, INPUT_EDGE_KIND.CONTROL].flatMap((kind) => {
    const ofKind = presses.filter(({ inputs }) => inputs[0]?.inputKind === kind)
    if (ofKind.length === 0) return []
    const bySource = new Map(ofKind.map(({ sourceId, inputs }) => [sourceId, inputs]))
    return [{
      kind,
      total: measurePresses(ofKind),
      sources: [...bySource].map(([sourceId, inputs]) => ({ sourceId, inputs, ...measurePresses(ofKind.filter((press) => press.sourceId === sourceId)) })),
    }]
  })
}
