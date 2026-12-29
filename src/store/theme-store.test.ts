import { afterEach, describe, expect, it, vi } from 'vitest'
import { stubSavedState } from '@tests/saved-state'
import { THEME_PREFERENCE } from '@/theme/theme'

async function loadSavedTheme(theme: unknown) {
  stubSavedState({ theme })
  const { useThemeStore } = await import('./theme-store')
  return useThemeStore.getState().theme
}

afterEach(() => vi.unstubAllGlobals())

describe('saved theme', () => {
  it('is used only when the value is a known theme preference', async () => {
    expect(await loadSavedTheme(THEME_PREFERENCE.LIGHT)).toBe(THEME_PREFERENCE.LIGHT)
    expect(await loadSavedTheme(THEME_PREFERENCE.DARK)).toBe(THEME_PREFERENCE.DARK)
    expect(await loadSavedTheme(THEME_PREFERENCE.SYSTEM)).toBe(THEME_PREFERENCE.SYSTEM)
    expect(await loadSavedTheme('sepia')).toBe(THEME_PREFERENCE.SYSTEM)
    expect(await loadSavedTheme(undefined)).toBe(THEME_PREFERENCE.SYSTEM)
  })
})
