import { getFirstTick } from './matched-inputs'
import type { StagePartial } from './types'

export function getEarliestTick(ticks: readonly (number | undefined)[]): number | undefined {
  const known = ticks.filter((tick) => tick !== undefined)
  return known.length > 0 ? Math.min(...known) : undefined
}

export function mergePartials(partials: readonly StagePartial[]): StagePartial | undefined {
  const [first, ...others] = partials
  if (!first) return undefined
  const furthest = others.reduce((best, partial) => {
    const length = partial.matched.length - best.matched.length
    if (length !== 0) return length > 0 ? partial : best
    if (partial.startTick !== best.startTick) return (partial.startTick ?? -Infinity) > (best.startTick ?? -Infinity) ? partial : best
    return getFirstTick(partial.matched) >= getFirstTick(best.matched) ? partial : best
  }, first)
  return { ...furthest, startTick: getEarliestTick(partials.map((partial) => partial.startTick)) }
}
