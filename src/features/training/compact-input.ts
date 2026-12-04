import { createSchemeEddieinputParser } from './input-actions'
import { getMotionGroups, MOTION_GROUP_MODE } from './input-motion-groups'
import type { InputHistorySegment } from './input-history-data'
import type { InputScheme } from './types'

export function getCompactInputGroups(source: string | undefined, scheme: InputScheme, macros: Record<string, string>, segments?: InputHistorySegment[]) {
  const parser = createSchemeEddieinputParser(scheme, macros)
  const steps = segments
    ? segments.flatMap((segment) => parser.parse(segment.source).steps)
    : parser.parse(source ?? '').steps
  return getMotionGroups(steps, scheme, MOTION_GROUP_MODE.compact)
}
