import { includesPress } from '@/engine'
import { compareButtonPriority, type ButtonPriority } from '../button-priority'
import { DEFAULT_PRIORITY } from '../command'
import { getPriority } from '../features/priority'
import { coversDirections, getButtonInputs, getDirections, getFinalStage, getLeniencies } from '../matched-inputs'
import type { CandidateMatch, CandidateResolver } from '../types'

function countDirections(candidate: CandidateMatch): number {
  return getDirections(candidate.matched).length
}

function countButtons(candidate: CandidateMatch): number {
  return candidate.matched.length - countDirections(candidate)
}

function isChain({ command }: CandidateMatch): boolean {
  return command.stages.filter((stage) => stage.buttons !== undefined).length > 1
}

function getOwnPriority({ command, stages }: CandidateMatch): number {
  return getPriority(command) + (stages.at(-1)?.priority ?? DEFAULT_PRIORITY)
}

// A chain that ends with a special is worth at least as much as that special.
function getRankedPriority(candidate: CandidateMatch, completed: readonly CandidateMatch[]): number {
  const finalStage = getFinalStage(candidate.matched)
  const buttonInputs = getButtonInputs(finalStage)
  const endings = candidate.command.stages.length === 1 ? [] : completed.filter((other) => (
    other.command.stages.length === 1
      && coversDirections(finalStage, getDirections(other.matched))
      && getButtonInputs(other.matched).every((input) => includesPress(buttonInputs, input))
  ))
  return Math.max(getOwnPriority(candidate), ...endings.map((ending) => getOwnPriority(ending)))
}

const RANKINGS: readonly ((candidate: CandidateMatch, completed: readonly CandidateMatch[]) => number)[] = [
  getRankedPriority,
  (candidate) => isChain(candidate) ? 1 : 0,
  countDirections,
  countButtons,
  (candidate) => -getLeniencies(candidate).length,
  (candidate) => candidate.stages.at(-1)?.startTick ?? 0,
]

function compareCandidates(
  first: CandidateMatch,
  second: CandidateMatch,
  completed: readonly CandidateMatch[],
  buttonPriority: ButtonPriority | undefined,
): number {
  for (const rank of RANKINGS) {
    const difference = rank(second, completed) - rank(first, completed)
    if (difference !== 0) return difference
  }
  return compareButtonPriority(getFinalStage(first.matched), getFinalStage(second.matched), buttonPriority)
}

export const priorityResolver: CandidateResolver = {
  id: 'priority',
  resolve(completed, { buttonPriority }) {
    return [...completed].sort((first, second) => compareCandidates(first, second, completed, buttonPriority))[0]
  },
}
