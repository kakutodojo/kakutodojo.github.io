import type { I18n } from '@lingui/core'
import { LENIENCY } from '@/engine/implementations/2d/sequence/leniency'
import type { InputQualityReport } from '@/engine/observers/input-quality'
import { INPUT_PART } from '@/engine/observers/input-quality-parts'
import { formatDuration, formatFrames } from '@/i18n/format'
import type { CommandNotation } from '@/lib/notation-format'

type InputPart = StageReport['parts'][number]['part']
type StageReport = InputQualityReport['stages'][number]

const PART_DESCRIBERS: Readonly<Record<InputPart, (inputs: readonly string[], duration: string, isPositive: boolean, notation: CommandNotation, i18n: I18n) => string>> = {
  [INPUT_PART.DIRECTION]: ([from = '', to = ''], duration, isPositive, notation, i18n) => {
    const formattedFrom = notation.formatPart(from)
    if (from && from === to) return i18n.t('inputTrainer.stage.motionSlowAfterDirection', { direction: formattedFrom, duration })
    const formattedTo = notation.formatPart(to)
    return isPositive
      ? i18n.t('inputTrainer.stage.transitionSlow', { from: formattedFrom, to: formattedTo, duration })
      : i18n.t('inputTrainer.stage.transitionEarly', { from: formattedFrom, to: formattedTo, duration })
  },
  [INPUT_PART.REPEATED_TAP]: (inputs, duration, isPositive, notation, i18n) => {
    const input = notation.formatPart(...inputs)
    return isPositive
      ? i18n.t('inputTrainer.stage.secondTapLate', { input, duration })
      : i18n.t('inputTrainer.stage.secondTapEarly', { input, duration })
  },
  [INPUT_PART.BUTTON]: (inputs, duration, isLate, notation, i18n) => {
    const input = notation.formatPart(...inputs)
    return isLate ? i18n.t('inputTrainer.stage.buttonLate', { input, duration }) : i18n.t('inputTrainer.stage.buttonEarly', { input, duration })
  },
  [INPUT_PART.CHORD]: (inputs, duration, _isLate, notation, i18n) => i18n.t('inputTrainer.stage.buttonsApart', { input: notation.formatPart(...inputs), duration }),
  [INPUT_PART.HOLD]: (inputs, duration, isLong, notation, i18n) => {
    const input = notation.formatPart(...inputs)
    return isLong ? i18n.t('inputTrainer.stage.holdTooLong', { input, duration }) : i18n.t('inputTrainer.stage.holdTooShort', { input, duration })
  },
  [INPUT_PART.STAGE_GAP]: (_inputs, duration, isLate, _notation, i18n) => isLate ? i18n.t('inputTrainer.stage.followUpLate', { duration }) : i18n.t('inputTrainer.stage.followUpEarly', { duration }),
  [INPUT_PART.CANCELLED_MOVE]: (inputs, duration, isLong, notation, i18n) => {
    const input = notation.formatPart(...inputs)
    return isLong ? i18n.t('inputTrainer.stage.moveCanceledLate', { input, duration }) : i18n.t('inputTrainer.stage.moveCanceledEarly', { input, duration })
  },
}

const LENIENCY_DESCRIBERS: Readonly<Record<string, (i18n: I18n) => string>> = {
  [LENIENCY.SKIPPED_DIAGONAL]: (i18n) => i18n.t('inputTrainer.stage.leniencySkippedDiagonal'),
  [LENIENCY.EARLY_BUTTON]: (i18n) => i18n.t('inputTrainer.stage.leniencyEarlyButton'),
  [LENIENCY.NEGATIVE_EDGE]: (i18n) => i18n.t('inputTrainer.stage.leniencyNegativeEdge'),
}

export function describeStage(stage: StageReport, notation: CommandNotation, i18n: I18n): string[] {
  const { completed, parts, motionFrames, durationMs, firstHold, gapFromPrevious, gapMarginFrames, strayDirections, leniencyUsed = [] } = stage
  const idealText = parts.some(({ part }) => part === INPUT_PART.CANCELLED_MOVE) ? i18n.t('inputTrainer.stage.idealCancel') : i18n.t('inputTrainer.stage.idealInputs')
  const offsets = parts.filter(({ offsetFrames }) => offsetFrames !== 0)
  return [
    ...(motionFrames === undefined ? [] : [i18n.t('inputTrainer.stage.motionLength', { duration: formatDuration(i18n, motionFrames, durationMs) })]),
    ...(firstHold ? [i18n.t('inputTrainer.stage.firstHold', { input: notation.formatPart(firstHold.step), duration: formatFrames(i18n, firstHold.frames) })] : []),
    ...offsets.map(({ part, inputs, offsetFrames }) => PART_DESCRIBERS[part](inputs, formatFrames(i18n, Math.abs(offsetFrames)), offsetFrames > 0, notation, i18n)),
    ...leniencyUsed.map((leniency) => LENIENCY_DESCRIBERS[leniency]?.(i18n) ?? i18n.t('inputTrainer.stage.leniencyGeneric')),
    ...(completed && parts.length > 0 && offsets.length === 0 && leniencyUsed.length === 0 ? [idealText] : []),
    ...strayDirections.map(({ step, frames }) => i18n.t('inputTrainer.stage.strayDirection', { input: notation.formatPart(step), duration: formatFrames(i18n, frames) })),
    ...(gapFromPrevious === undefined ? [] : [i18n.t('inputTrainer.stage.gapFromPrevious', { duration: formatFrames(i18n, gapFromPrevious) })]),
    ...(gapMarginFrames === undefined ? [] : [i18n.t('inputTrainer.stage.gapMargin', { duration: formatFrames(i18n, gapMarginFrames) })]),
  ]
}
