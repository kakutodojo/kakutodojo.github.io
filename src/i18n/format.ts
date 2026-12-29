import type { I18n } from '@lingui/core'

export const DETAIL_SEPARATOR = ' · '
const MILLISECOND_DECIMAL_PLACES = 0
const AVERAGE_FRAME_DECIMAL_PLACES = 1
const decimalFormats = new Map<string, Intl.NumberFormat>()

export function formatDecimal({ locale }: I18n, value: number, digits: number): string {
  const key = `${locale}:${digits}`
  let format = decimalFormats.get(key)
  if (!format) {
    format = new Intl.NumberFormat(locale, { useGrouping: false, minimumFractionDigits: digits, maximumFractionDigits: digits })
    decimalFormats.set(key, format)
  }
  // Suppress negative zero.
  return format.format(Number(value.toFixed(digits)) + 0)
}

export function formatList({ locale }: I18n, items: readonly string[]): string {
  return new Intl.ListFormat(locale).format(items)
}

export function formatFrames(i18n: I18n, count: number): string {
  return i18n.t('format.frames', { count })
}

export function formatAverageFrames(i18n: I18n, frames: number): string {
  return formatFrames(i18n, Number(frames.toFixed(AVERAGE_FRAME_DECIMAL_PLACES)))
}

export function formatFrameUnit(i18n: I18n, count: number): string {
  return i18n.t('format.frameUnit', { count })
}

export function formatMilliseconds(i18n: I18n, milliseconds: number): string {
  const value = formatDecimal(i18n, milliseconds, MILLISECOND_DECIMAL_PLACES)
  return i18n.t('format.milliseconds', { value })
}

export function formatDuration(i18n: I18n, frames: number, milliseconds: number | undefined): string {
  return milliseconds === undefined ? formatFrames(i18n, frames) : `${formatFrames(i18n, frames)}${DETAIL_SEPARATOR}${formatMilliseconds(i18n, milliseconds)}`
}
