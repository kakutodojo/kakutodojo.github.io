import { getPlaybackLines } from './playback-config-lines'
import { PlaybackConfigParser } from './playback-config-parser'
import type { ImportedPlayback } from './playback-config-types'

export type { ImportedPlayback, ImportedSection, ImportedSequence } from './playback-config-types'

export function parsePlaybackConfig(source: string): ImportedPlayback {
  const lines = getPlaybackLines(source)
  if (lines.length === 0) throw new Error('The playback file is empty.')

  return new PlaybackConfigParser(lines).parse()
}
