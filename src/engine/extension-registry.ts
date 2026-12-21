export const DEFAULT_EXTENSION_ID = 'default'

export function createExtensionRegistry<T, Metadata extends object = object>(label: string) {
  const entries = new Map<string, { implementation: T; metadata?: Metadata }>()

  function register(id: string, implementation: T, metadata?: Metadata) {
    if (entries.has(id)) throw new Error(`Engine extension “${label}:${id}” is already registered.`)
    entries.set(id, metadata ? { implementation, metadata } : { implementation })
  }

  function require(id: string): T {
    const entry = entries.get(id)
    if (!entry) throw new Error(`Unknown engine extension “${label}:${id}”.`)
    return entry.implementation
  }

  function getMetadata(id: string) {
    return entries.get(id)?.metadata
  }

  function validateSelection(id: string, source: string) {
    if (!entries.has(id)) throw new Error(`Invalid engine extension in ${source}: unknown ${label} “${id}”.`)
  }

  return { label, register, require, has: entries.has.bind(entries), getMetadata, validateSelection }
}

export type ExtensionRegistry<T, Metadata extends object = object> = ReturnType<typeof createExtensionRegistry<T, Metadata>>
