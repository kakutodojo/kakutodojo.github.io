import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { isRecord } from '@/engine'
import { isThemePreference, THEME_PREFERENCE, THEME_STORAGE_KEY, type ThemePreference } from '@/theme/theme'

type ThemeStore = {
  theme: ThemePreference
  setTheme: (theme: ThemePreference) => void
}

export const useThemeStore = create<ThemeStore>()(persist((set) => ({
  theme: THEME_PREFERENCE.SYSTEM,
  setTheme: (theme) => set({ theme }),
}), {
  name: THEME_STORAGE_KEY,
  merge: (saved, current) => isRecord(saved) && isThemePreference(saved.theme) ? { ...current, theme: saved.theme } : current,
}))
