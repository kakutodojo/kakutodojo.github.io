import { vi } from 'vitest'

const DEFAULT_PERSIST_VERSION = 0

export function stubSavedState(state: unknown) {
  vi.resetModules()
  const localStorage = { getItem: () => JSON.stringify({ state, version: DEFAULT_PERSIST_VERSION }), setItem: () => undefined, removeItem: () => undefined }
  vi.stubGlobal('localStorage', localStorage)
  vi.stubGlobal('window', { localStorage })
}
