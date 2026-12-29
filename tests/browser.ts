import { vi } from 'vitest'

type BrowserStub = {
  languages?: string[]
  setItem?: () => void
  matchMedia?: () => { matches: boolean }
}

export function stubBrowser({ languages = ['en-US'], setItem = () => undefined, matchMedia }: BrowserStub = {}) {
  vi.resetModules()
  vi.stubGlobal('window', { navigator: { languages }, matchMedia, localStorage: { getItem: () => null, setItem, removeItem: () => undefined } })
}
