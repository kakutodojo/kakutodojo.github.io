import { describe, expect, it } from 'vitest'
import { createExtensionRegistry, DEFAULT_EXTENSION_ID } from './index'

const EXTENSION_CATEGORY = 'test-extension'
const UNKNOWN_EXTENSION_ID = 'missing'

describe('extension registry', () => {
  it('registers and resolves typed extensions by id', () => {
    const registry = createExtensionRegistry<() => number>(EXTENSION_CATEGORY)
    const result = 7
    registry.register(DEFAULT_EXTENSION_ID, () => result)

    expect(registry.require(DEFAULT_EXTENSION_ID)()).toBe(result)
    expect(registry.has(DEFAULT_EXTENSION_ID)).toBe(true)
    expect(registry.has(UNKNOWN_EXTENSION_ID)).toBe(false)
  })

  it('rejects duplicate and unknown extensions', () => {
    const registry = createExtensionRegistry<() => void>(EXTENSION_CATEGORY)
    registry.register(DEFAULT_EXTENSION_ID, () => {})

    expect(() => registry.register(DEFAULT_EXTENSION_ID, () => {})).toThrow('already registered')
    expect(() => registry.require(UNKNOWN_EXTENSION_ID)).toThrow(`Unknown engine extension “${EXTENSION_CATEGORY}:${UNKNOWN_EXTENSION_ID}”`)
    expect(() => registry.validateSelection(DEFAULT_EXTENSION_ID, 'test.extension')).not.toThrow()
    expect(() => registry.validateSelection(UNKNOWN_EXTENSION_ID, 'test.extension')).toThrow(`unknown ${EXTENSION_CATEGORY} “${UNKNOWN_EXTENSION_ID}”`)
  })

  it('keeps unrelated extension categories independent', () => {
    const first = createExtensionRegistry<() => number>('first')
    const second = createExtensionRegistry<() => number>('second')
    const sharedId = 'shared'
    first.register(sharedId, () => 1)
    second.register(sharedId, () => 2)

    expect(first.require(sharedId)()).toBe(1)
    expect(second.require(sharedId)()).toBe(2)
  })
})
