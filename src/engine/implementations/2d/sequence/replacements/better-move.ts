import { getPresses } from '@/engine'
import { getButtonInputs, getDirections, getFinalStage } from '../matched-inputs'
import type { ReplacementRule } from '../types'

export const betterMoveReplacement: ReplacementRule = {
  id: 'better-move',
  canReplace(entries, move) {
    const replaced = getFinalStage(move.matched)
    const directionCount = getDirections(entries).length
    const hasLongerMotion = directionCount > 1 && directionCount > getDirections(replaced).length
    const morePresses = getPresses(entries).length - getPresses(replaced).length
    return hasLongerMotion || morePresses > 0 || (morePresses === 0 && getButtonInputs(entries).length > getButtonInputs(replaced).length)
  },
  replacementFrames({ simultaneousButtonWindow, earlyButtonFrames }) {
    return Math.max(simultaneousButtonWindow, earlyButtonFrames)
  },
}
