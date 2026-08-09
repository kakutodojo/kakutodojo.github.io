export const DEFAULT_IMPORTED_SEQUENCE_DESCRIPTION = 'Sequence'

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
  | { kind: 'sequence'; sequence: ImportedSequence }
  | { kind: 'mixup'; description: string; options: ImportedMixupOption[] }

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
