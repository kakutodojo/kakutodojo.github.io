import { getPlaybackLines } from './playback-config-lines'
import { PlaybackConfigParser } from './playback-config-parser'
import type { ImportedPlayback } from './playback-config-types'

export function parsePlaybackConfig(source: string): ImportedPlayback {
  return new PlaybackConfigParser(getPlaybackLines(source)).parse()
}
