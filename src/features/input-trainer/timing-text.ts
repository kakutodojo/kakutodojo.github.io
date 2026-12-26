import { getInputLabel } from '@/features/controller/controls'
import type { CommandNotation } from '@/lib/notation-format'
import { formatMilliseconds } from './drill-feedback'
import { BUTTON_GAP_RESULT, getButtonGapResult, isOverlap, type AttemptTiming, type getTimingStats } from './input-timing'

const GAP_RESULT_LABELS = {
  [BUTTON_GAP_RESULT.SAFE]: 'always works',
  [BUTTON_GAP_RESULT.LUCKY]: 'works only sometimes',
  [BUTTON_GAP_RESULT.LATE]: 'too late',
} as const

type Overlap = AttemptTiming['overlaps'][number]
type TimingStats = ReturnType<typeof getTimingStats>

export function formatControls(controls: Overlap['controls']): string {
  return controls.map((control) => getInputLabel(control)).join(' + ')
}

function formatTimes(count: number): string {
  return count === 1 ? 'once' : `${count} times`
}

export function describeAttemptTiming({ buttonGap, buttonDelayMs, overlaps }: AttemptTiming, windowFrames: number | undefined, notation?: CommandNotation): string[] {
  const gapResult = buttonGap && windowFrames !== undefined ? `: ${GAP_RESULT_LABELS[getButtonGapResult(buttonGap.gapMs, windowFrames)]}` : ''
  return [
    ...(buttonGap ? [`${notation?.formatPart(buttonGap.second) ?? buttonGap.second} came ${formatMilliseconds(buttonGap.gapMs)} after ${notation?.formatPart(buttonGap.first) ?? buttonGap.first}${gapResult}.`] : []),
    ...(buttonDelayMs === undefined ? [] : [`The button came ${formatMilliseconds(Math.abs(buttonDelayMs))} ${buttonDelayMs < 0 ? 'before' : 'after'} the last direction.`]),
    ...overlaps.map(({ controls, overlapMs }) => {
      const label = formatControls(controls)
      if (isOverlap(overlapMs)) return `${label} were held together for ${formatMilliseconds(overlapMs)}.`
      if (overlapMs === 0) return `${label} were never held together: one was let go as the other was pressed.`
      return `${label} were never held together: ${formatMilliseconds(-overlapMs)} apart.`
    }),
  ]
}

export function describeTimingStats({ buttonGap, buttonDelay, overlaps }: TimingStats, notation?: CommandNotation): string[] {
  const results = buttonGap?.results && Object.values(BUTTON_GAP_RESULT).filter((result) => buttonGap.results?.[result]).map((result) => `${buttonGap.results?.[result]} × ${GAP_RESULT_LABELS[result]}`)
  return [
    ...(results ? [`Gap between the two buttons: ${results.join(', ')}.`] : []),
    ...(buttonGap && buttonGap.count > 1 ? [`${notation?.formatPart(buttonGap.mostlyFirst) ?? buttonGap.mostlyFirst} came first ${buttonGap.mostlyFirstCount} of ${buttonGap.count} times.`] : []),
    ...(buttonDelay && buttonDelay.earlyCount > 0 ? [`The button came before the last direction ${formatTimes(buttonDelay.earlyCount)}.`] : []),
    ...overlaps.filter(({ missedCount }) => missedCount > 0).map(({ controls, missedCount }) => `${formatControls(controls)} had no overlap ${formatTimes(missedCount)}.`),
  ]
}
