import { useSyncExternalStore } from 'react'
import { saveChoice } from '@/store/save-choice'
import { useThemeStore } from '@/store/theme-store'
import { LIGHT_MEDIA_QUERY, resolveTheme, THEME_ATTRIBUTE, THEME_META_COLORS, THEME_META_SELECTOR, type ResolvedTheme, type ThemePreference } from './theme'

function getSystemPrefersLight() {
  return globalThis.window?.matchMedia?.(LIGHT_MEDIA_QUERY).matches ?? false
}

function subscribeSystemTheme(onChange: () => void) {
  const mediaQuery = window.matchMedia(LIGHT_MEDIA_QUERY)
  mediaQuery.addEventListener('change', onChange)
  return () => mediaQuery.removeEventListener('change', onChange)
}

export function applyTheme(theme: ResolvedTheme) {
  document.documentElement.setAttribute(THEME_ATTRIBUTE, theme)
  document.querySelector(THEME_META_SELECTOR)?.setAttribute('content', THEME_META_COLORS[theme])
}

export function chooseTheme(theme: ThemePreference) {
  saveChoice(() => useThemeStore.getState().setTheme(theme))
}

export function useThemePreference(): ThemePreference {
  return useThemeStore((state) => state.theme)
}

export function useResolvedTheme(): ResolvedTheme {
  const preference = useThemePreference()
  const prefersLight = useSyncExternalStore(subscribeSystemTheme, getSystemPrefersLight, getSystemPrefersLight)
  return resolveTheme(preference, prefersLight)
}
