import type { MatchedInput } from '@/engine'
import { getButtonInputs } from './matched-inputs'

// Strongest first. Each group ties, and unlisted buttons come last.
export type ButtonPriority = readonly (readonly string[])[]

function getRanks(entries: readonly MatchedInput[], priority: ButtonPriority): number[] {
  return getButtonInputs(entries).map(({ button }) => {
    const rank = priority.findIndex((group) => group.includes(button))
    return rank === -1 ? priority.length : rank
  }).sort((first, second) => first - second)
}

export function compareButtonPriority(first: readonly MatchedInput[], second: readonly MatchedInput[], priority: ButtonPriority | undefined): number {
  if (!priority) return 0
  const [firstRanks, secondRanks] = [getRanks(first, priority), getRanks(second, priority)]
  for (const [index, rank] of firstRanks.entries()) {
    const other = secondRanks[index]
    if (other === undefined) break
    if (rank !== other) return rank - other
  }
  return secondRanks.length - firstRanks.length
}
