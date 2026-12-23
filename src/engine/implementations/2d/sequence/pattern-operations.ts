import type { ExtensionRegistry } from '@/engine'
import type { DirectionPatternMatcher, PatternOperations } from './types'
import { isKinded } from './validation'

export function createPatternOperations(matchers: ExtensionRegistry<DirectionPatternMatcher>): PatternOperations {
  const operations: PatternOperations = {
    validate(pattern, commandId) {
      if (!isKinded(pattern)) throw new Error(`Command “${commandId}” has an invalid direction pattern.`)
      if (!matchers.has(pattern.kind)) {
        throw new Error(`Command “${commandId}” has unknown direction pattern kind “${pattern.kind}”.`)
      }
      return matchers.require(pattern.kind).validate(pattern, commandId, operations)
    },
    match: (pattern, window, context) => matchers.require(pattern.kind).match(pattern, window, context),
    describe: (pattern) => matchers.require(pattern.kind).describe(pattern, operations),
    requiredHistoryFrames: (pattern) => matchers.require(pattern.kind).requiredHistoryFrames(pattern, operations),
    idealFrames: (pattern) => matchers.require(pattern.kind).idealFrames(pattern, operations),
    needsReleaseAfter: (pattern, previous) => matchers.require(pattern.kind).needsReleaseAfter?.(pattern, previous) ?? false,
  }
  return operations
}
