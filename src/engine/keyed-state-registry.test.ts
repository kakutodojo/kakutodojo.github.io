import { describe, expect, it } from 'vitest'
import { createKeyedStateRegistry } from './keyed-state-registry'

const isNumber = (value: unknown): value is number => typeof value === 'number'

describe('createKeyedStateRegistry', () => {
  it('stores and reads values without changing the previous bag', () => {
    const registry = createKeyedStateRegistry('test state')
    const key = registry.defineKey('count', 'owner', isNumber)
    const target: { systems?: Record<string, unknown> } = {}
    expect(registry.getValue(target.systems, key)).toBeUndefined()
    registry.setValue(target, key, 1)
    const before = target.systems
    registry.setValue(target, key, 2)
    expect(before).toEqual({ count: 1 })
    expect(registry.getValue(target.systems, key)).toBe(2)
  })

  it('rejects a key claimed by another owner', () => {
    const registry = createKeyedStateRegistry('test state')
    registry.defineKey('count', 'first', isNumber)
    expect(() => registry.defineKey('count', 'first', isNumber)).not.toThrow()
    expect(() => registry.defineKey('count', 'second', isNumber)).toThrow('already claimed by “first”')
  })

  it('rejects stored values of another shape', () => {
    const registry = createKeyedStateRegistry('test state')
    const key = registry.defineKey('count', 'owner', isNumber)
    expect(() => registry.getValue({ count: 'one' }, key)).toThrow('Invalid test state value for “count”')
  })
})
