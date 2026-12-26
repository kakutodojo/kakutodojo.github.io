import type { InputQualityReport } from '@/engine/observers/input-quality'
import { INPUT_PART } from '@/engine/observers/input-quality-parts'
import type { CommandNotation } from '@/lib/notation-format'
import { formatDuration, formatFrames } from './drill-feedback'

type StageReport = InputQualityReport['stages'][number]
type StagePart = StageReport['parts'][number]

type PartWords = { late: string; early: string; describe: (input: string) => string }

const LATE = 'late'
const EARLY = 'early'
const LONGER = 'longer than needed'
const TOO_SHORT = 'too short'
const APART = 'apart'

const PART_WORDS: Readonly<Record<StagePart['part'], PartWords>> = {
  [INPUT_PART.DIRECTION]: { late: 'too long', early: TOO_SHORT, describe: (input) => `${input} held` },
  [INPUT_PART.BUTTON]: { late: LATE, early: EARLY, describe: (input) => input },
  [INPUT_PART.CHORD]: { late: APART, early: APART, describe: (input) => input },
  [INPUT_PART.HOLD]: { late: LONGER, early: TOO_SHORT, describe: (input) => `Hold of ${input}` },
  [INPUT_PART.STAGE_GAP]: { late: LATE, early: EARLY, describe: () => 'Follow-up' },
  [INPUT_PART.CANCELLED_MOVE]: { late: LONGER, early: TOO_SHORT, describe: (input) => `${input} active` },
}

function describePart({ part, inputs, offsetFrames }: StagePart, notation: CommandNotation): string {
  const { late, early, describe } = PART_WORDS[part]
  return `${describe(notation.formatPart(...inputs))} ${formatFrames(Math.abs(offsetFrames))} ${offsetFrames > 0 ? late : early}`
}

export function describeStage(stage: StageReport, notation: CommandNotation): string[] {
  const { completed, parts, motionFrames, durationMs, firstHold, gapFromPrevious, gapMarginFrames, strayDirections } = stage
  const idealText = parts.some(({ part }) => part === INPUT_PART.CANCELLED_MOVE) ? 'Canceled as early as possible' : 'Every input on its ideal frame'
  const offsets = parts.filter(({ offsetFrames }) => offsetFrames !== 0)
  return [
    ...(motionFrames === undefined ? [] : [`Took ${formatDuration(motionFrames, durationMs)}`]),
    ...(firstHold ? [`${notation.formatPart(firstHold.step)} held ${formatFrames(firstHold.frames)} first`] : []),
    ...offsets.map((part) => describePart(part, notation)),
    ...(completed && parts.length > 0 && offsets.length === 0 ? [idealText] : []),
    ...strayDirections.map(({ step, frames }) => `Stray ${notation.formatPart(step)} for ${formatFrames(frames)}`),
    ...(gapFromPrevious === undefined ? [] : [`${formatFrames(gapFromPrevious)} after the part before`]),
    ...(gapMarginFrames === undefined ? [] : [`${formatFrames(gapMarginFrames)} to spare`]),
  ]
}
