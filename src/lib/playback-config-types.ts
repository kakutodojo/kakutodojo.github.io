export const DEFAULT_IMPORTED_SEQUENCE_DESCRIPTION = 'Sequence'
export const DEFAULT_PLAYBACK_LOOP_COUNT = 1
export const MIN_PLAYBACK_LOOP_COUNT = 1
export const DEFAULT_MIXUP_WEIGHT = 1

export const PLAYBACK_BLOCK_KIND = {
  sequence: 'sequence',
  mixup: 'mixup',
} as const

export type ImportedSequence = {
  description: string
  source: string
  loops: number
}

export type ImportedMixupOption = {
  weight: number
  sequence: ImportedSequence
}

export type ImportedPlaybackBlock =
  | { kind: typeof PLAYBACK_BLOCK_KIND.sequence; sequence: ImportedSequence }
  | { kind: typeof PLAYBACK_BLOCK_KIND.mixup; description: string; options: ImportedMixupOption[] }

export type ImportedSection = {
  loops: number
  description: string
  blocks: ImportedPlaybackBlock[]
}

export type ImportedPlayback = {
  configPath: string
  sections: ImportedSection[]
}

export type PlaybackLine = {
  number: number
  text: string
}
