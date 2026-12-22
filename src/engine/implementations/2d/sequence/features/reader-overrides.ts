import type { SequenceReaderConfig } from '../presets'
import type { CommandFeature, CompiledCommand } from '../types'

const READER_OVERRIDES_FEATURE_ID = 'reader-overrides'

type ReaderOverrides = Partial<Pick<SequenceReaderConfig, 'skippedDiagonals'>>

function isReaderOverrides(value: unknown): value is ReaderOverrides {
  return typeof value === 'object' && value !== null
}

export const readerOverridesFeature: CommandFeature<ReaderOverrides> = {
  id: READER_OVERRIDES_FEATURE_ID,
  validate({ id, skippedDiagonals }) {
    if (skippedDiagonals === undefined) return undefined
    if (typeof skippedDiagonals !== 'boolean') throw new Error(`Command “${id}” has an invalid skippedDiagonals value.`)
    return { skippedDiagonals }
  },
}

export function getCommandConfig({ featureData }: CompiledCommand, config: SequenceReaderConfig): SequenceReaderConfig {
  const overrides = featureData[READER_OVERRIDES_FEATURE_ID]
  return isReaderOverrides(overrides) ? { ...config, ...overrides } : config
}
