import type { I18n } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import { getInputLabel } from '@/features/controller/controls'
import { formatMilliseconds } from '@/i18n/format'
import { SIMULTANEOUS_INPUT_SEPARATOR } from '@/lib/eddieinput'
import type { CommandNotation } from '@/lib/notation-format'
import { BUTTON_GAP_RESULT, getButtonGapResult, isOverlap, type AttemptTiming, type getTimingStats } from './input-timing'

const HELD_CONTROL_SEPARATOR = ` ${SIMULTANEOUS_INPUT_SEPARATOR} `
const GAP_RESULT_LABELS = {
  [BUTTON_GAP_RESULT.SAFE]: msg({ id: 'inputTrainer.timing.alwaysWorks' }),
  [BUTTON_GAP_RESULT.LUCKY]: msg({ id: 'inputTrainer.timing.sometimesWorks' }),
  [BUTTON_GAP_RESULT.LATE]: msg({ id: 'inputTrainer.timing.tooLate' }),
}

type Overlap = AttemptTiming['overlaps'][number]
type TimingStats = ReturnType<typeof getTimingStats>

const formatButton = (button: string, notation: CommandNotation | undefined) => notation?.formatPart(button) ?? button

function describeButtonGap(gapMs: number, first: string, second: string, result: string | undefined, i18n: I18n): string {
  const gap = formatMilliseconds(i18n, gapMs)
  return result === undefined ? i18n.t('inputTrainer.timing.gap', { second, gap, first }) : i18n.t('inputTrainer.timing.gapWithResult', { second, gap, first, result })
}

function describeButtonDelay(delayMs: number, i18n: I18n): string {
  const delay = formatMilliseconds(i18n, Math.abs(delayMs))
  return delayMs < 0 ? i18n.t('inputTrainer.timing.buttonBeforeDirection', { delay }) : i18n.t('inputTrainer.timing.buttonAfterDirection', { delay })
}

export function formatControls(controls: Overlap['controls'], i18n: I18n): string {
  return controls.map((control) => getInputLabel(control, i18n)).join(HELD_CONTROL_SEPARATOR)
}

export function describeAttemptTiming({ buttonGap, buttonDelayMs, overlaps }: AttemptTiming, windowFrames: number | undefined, i18n: I18n, notation?: CommandNotation): string[] {
  const gapResult = buttonGap && windowFrames !== undefined ? i18n.t(GAP_RESULT_LABELS[getButtonGapResult(buttonGap.gapMs, windowFrames)]) : undefined
  return [
    ...(buttonGap ? [describeButtonGap(buttonGap.gapMs, formatButton(buttonGap.first, notation), formatButton(buttonGap.second, notation), gapResult, i18n)] : []),
    ...(buttonDelayMs === undefined ? [] : [describeButtonDelay(buttonDelayMs, i18n)]),
    ...overlaps.map((overlap) => {
      const controls = formatControls(overlap.controls, i18n)
      const { overlapMs } = overlap
      if (isOverlap(overlapMs)) return i18n.t('inputTrainer.timing.heldTogether', { controls, duration: formatMilliseconds(i18n, overlapMs) })
      return overlapMs === 0
        ? i18n.t('inputTrainer.timing.releasedOnPress', { controls })
        : i18n.t('inputTrainer.timing.neverHeldTogether', { controls, gap: formatMilliseconds(i18n, -overlapMs) })
    }),
  ]
}

export function describeTimingStats({ buttonGap, buttonDelay, overlaps }: TimingStats, i18n: I18n, notation?: CommandNotation): string[] {
  const results = buttonGap?.results && Object.values(BUTTON_GAP_RESULT).filter((result) => buttonGap.results?.[result]).map((result) => `${buttonGap.results?.[result]} × ${i18n.t(GAP_RESULT_LABELS[result])}`)
  return [
    ...(results ? [i18n.t('inputTrainer.timing.buttonGapResults', { results: results.join(', ') })] : []),
    ...(buttonGap && buttonGap.count > 1 ? [i18n.t('inputTrainer.timing.firstButtonCount', { button: formatButton(buttonGap.mostlyFirst, notation), firstCount: buttonGap.mostlyFirstCount, count: buttonGap.count })] : []),
    ...(buttonDelay && buttonDelay.earlyCount > 0 ? [i18n.t('inputTrainer.timing.buttonBeforeDirectionCount', { count: buttonDelay.earlyCount })] : []),
    ...overlaps.filter(({ missedCount }) => missedCount > 0).map(({ controls, missedCount }) => i18n.t('inputTrainer.timing.noOverlapCount', { controls: formatControls(controls, i18n), count: missedCount })),
  ]
}
