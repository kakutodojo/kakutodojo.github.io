import { afterEach, describe, expect, it, vi } from 'vitest'
import { stubSavedState } from '@tests/saved-state'

async function loadChosenLocale(chosenLocale: unknown) {
  stubSavedState({ chosenLocale })
  const { useLocaleStore } = await import('./locale-store')
  return useLocaleStore.getState().chosenLocale
}

afterEach(() => vi.unstubAllGlobals())

describe('saved language', () => {
  it('is used only when the app has it', async () => {
    expect(await loadChosenLocale('ru')).toBe('ru')
    expect(await loadChosenLocale('fr')).toBeUndefined()
    expect(await loadChosenLocale(undefined)).toBeUndefined()
  })
})
