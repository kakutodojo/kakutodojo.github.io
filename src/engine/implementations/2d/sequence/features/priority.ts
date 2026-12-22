import { DEFAULT_PRIORITY } from '../command'
import type { CommandFeature, CompiledCommand } from '../types'

const PRIORITY_FEATURE_ID = 'priority'

export const priorityFeature: CommandFeature<number> = {
  id: PRIORITY_FEATURE_ID,
  validate(command) {
    const { priority } = command
    if (priority === undefined) return undefined
    if (typeof priority !== 'number' || !Number.isInteger(priority)) throw new Error(`Command “${command.id}” has an invalid priority.`)
    return priority
  },
}

export function getPriority(command: CompiledCommand): number {
  const priority = command.featureData[PRIORITY_FEATURE_ID]
  return typeof priority === 'number' ? priority : DEFAULT_PRIORITY
}
