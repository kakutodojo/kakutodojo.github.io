import { DEFAULT_EXTENSION_ID, type ExtensionRegistry, type InputReaderStrategy } from '@/engine'

export const nullInputReader: InputReaderStrategy = () => ({ recognized: [] })

export function registerNullInputReader(registry: ExtensionRegistry<InputReaderStrategy>) {
  registry.register(DEFAULT_EXTENSION_ID, nullInputReader)
}
