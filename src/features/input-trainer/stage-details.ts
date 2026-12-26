import type { I18n } from '@lingui/core'
import type { InputQualityReport } from '@/engine/observers/input-quality'
import { INPUT_PART } from '@/engine/observers/input-quality-parts'
import { formatDuration, formatFrames } from '@/i18n/format'
import type { CommandNotation } from '@/lib/notation-format'

type InputPart = StageReport['parts'][number]['part']
type StageReport = InputQualityReport['stages'][number]

const PART_DESCRIBERS: Readonly<Record<InputPart, (input: string, duration: string, isPositive: boolean, i18n: I18n) => string>> = {
  [INPUT_PART.DIRECTION]: (input, duration, isLong, i18n) => isLong ? i18n.t('inputTrainer.stage.directionTooLong', { input, duration }) : i18n.t('inputTrainer.stage.directionTooShort', { input, duration }),
  [INPUT_PART.BUTTON]: (input, duration, isLate, i18n) => isLate ? i18n.t('inputTrainer.stage.buttonLate', { input, duration }) : i18n.t('inputTrainer.stage.buttonEarly', { input, duration }),
  [INPUT_PART.CHORD]: (input, duration, _isLate, i18n) => i18n.t('inputTrainer.stage.buttonsApart', { input, duration }),
  [INPUT_PART.HOLD]: (input, duration, isLong, i18n) => isLong ? i18n.t('inputTrainer.stage.holdTooLong', { input, duration }) : i18n.t('inputTrainer.stage.holdTooShort', { input, duration }),
  [INPUT_PART.STAGE_GAP]: (_input, duration, isLate, i18n) => isLate ? i18n.t('inputTrainer.stage.followUpLate', { duration }) : i18n.t('inputTrainer.stage.followUpEarly', { duration }),
  [INPUT_PART.CANCELLED_MOVE]: (input, duration, isLong, i18n) => isLong ? i18n.t('inputTrainer.stage.moveCanceledLate', { input, duration }) : i18n.t('inputTrainer.stage.moveCanceledEarly', { input, duration }),
}

export function describeStage(stage: StageReport, notation: CommandNotation, i18n: I18n): string[] {
  const { completed, parts, motionFrames, durationMs, firstHold, gapFromPrevious, gapMarginFrames, strayDirections } = stage
  const idealText = parts.some(({ part }) => part === INPUT_PART.CANCELLED_MOVE) ? i18n.t('inputTrainer.stage.idealCancel') : i18n.t('inputTrainer.stage.idealInputs')
  const offsets = parts.filter(({ offsetFrames }) => offsetFrames !== 0)
  return [
    ...(motionFrames === undefined ? [] : [i18n.t('inputTrainer.stage.motionLength', { duration: formatDuration(i18n, motionFrames, durationMs) })]),
    ...(firstHold ? [i18n.t('inputTrainer.stage.firstHold', { input: notation.formatPart(firstHold.step), duration: formatFrames(i18n, firstHold.frames) })] : []),
    ...offsets.map(({ part, inputs, offsetFrames }) => PART_DESCRIBERS[part](notation.formatPart(...inputs), formatFrames(i18n, Math.abs(offsetFrames)), offsetFrames > 0, i18n)),
    ...(completed && parts.length > 0 && offsets.length === 0 ? [idealText] : []),
    ...strayDirections.map(({ step, frames }) => i18n.t('inputTrainer.stage.strayDirection', { input: notation.formatPart(step), duration: formatFrames(i18n, frames) })),
    ...(gapFromPrevious === undefined ? [] : [i18n.t('inputTrainer.stage.gapFromPrevious', { duration: formatFrames(i18n, gapFromPrevious) })]),
    ...(gapMarginFrames === undefined ? [] : [i18n.t('inputTrainer.stage.gapMargin', { duration: formatFrames(i18n, gapMarginFrames) })]),
  ]
}
