type KeyedStateKey<Value> = {
  id: string
  accepts: (value: unknown) => value is Value
}

type SystemsOwner = { systems?: Record<string, unknown> }

export function createKeyedStateRegistry(label: string) {
  const owners = new Map<string, string>()

  function defineKey<Value>(id: string, ownerId: string, accepts: (value: unknown) => value is Value): KeyedStateKey<Value> {
    const owner = owners.get(id)
    if (owner !== undefined && owner !== ownerId) {
      throw new Error(`${label} key “${id}” is already claimed by “${owner}”; “${ownerId}” cannot reuse it.`)
    }
    owners.set(id, ownerId)
    return { id, accepts }
  }

  function assertAccepted<Value>(key: KeyedStateKey<Value>, value: unknown): asserts value is Value {
    if (!key.accepts(value)) throw new Error(`Invalid ${label} value for “${key.id}”.`)
  }

  function getValue<Value>(bag: Record<string, unknown> | undefined, key: KeyedStateKey<Value>): Value | undefined {
    const value = bag?.[key.id]
    if (value === undefined) return undefined
    assertAccepted(key, value)
    return value
  }

  function setValue<Value>(target: SystemsOwner, key: KeyedStateKey<Value>, value: Value) {
    assertAccepted(key, value)
    target.systems = { ...target.systems, [key.id]: value }
  }

  return { defineKey, getValue, setValue }
}
