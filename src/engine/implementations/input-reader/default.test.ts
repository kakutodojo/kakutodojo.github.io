import { describe, expect, it } from 'vitest'
import {
  createExtensionRegistry,
  createPlayerState,
  DEFAULT_EXTENSION_ID,
  type InputReaderStrategy,
} from '@/engine'
import { nullInputReader, registerNullInputReader } from './default'

describe('nullInputReader', () => {
  it('recognizes nothing', () => {
    const result = nullInputReader(
      { id: 'null', kind: DEFAULT_EXTENSION_ID, commands: [] },
      createPlayerState('player', undefined),
      { direction: {}, held: [], pressed: [], released: [] },
      { tick: 1 },
    )
    expect(result).toEqual({ recognized: [] })
  })

  it('registers under the default extension id', () => {
    const registry = createExtensionRegistry<InputReaderStrategy>('input-reader')
    registerNullInputReader(registry)
    expect(registry.require(DEFAULT_EXTENSION_ID)).toBe(nullInputReader)
  })
})
