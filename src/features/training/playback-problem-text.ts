import type { I18n } from '@lingui/core'
import { getParseErrorMessage } from '@/lib/translated-error'
import type { PlaybackError, PlaybackLocation, PlaybackWarning } from './playback-validation'

function describeLocation({ section, block, option }: PlaybackLocation, i18n: I18n): string {
  return option === undefined
    ? i18n.t('training.playback.sequenceLocation', { section, sequence: block })
    : i18n.t('training.playback.mixupLocation', { section, mixup: block, option })
}

export function describePlaybackError({ location, cause }: PlaybackError, i18n: I18n): string {
  const reason = `${describeLocation(location, i18n)}: ${getParseErrorMessage(cause, i18n)}`
  return i18n.t('training.playback.cannotGenerate', { reason })
}

export function describePlaybackWarning({ location, unavailableAction }: PlaybackWarning, i18n: I18n): string {
  return i18n.t('training.playback.unboundAction', { location: describeLocation(location, i18n), action: unavailableAction })
}
