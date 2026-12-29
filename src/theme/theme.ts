export const RESOLVED_THEME = {
  LIGHT: 'light',
  DARK: 'dark',
} as const

export type ResolvedTheme = (typeof RESOLVED_THEME)[keyof typeof RESOLVED_THEME]

export const THEME_PREFERENCE = {
  SYSTEM: 'system',
  ...RESOLVED_THEME,
} as const

export type ThemePreference = (typeof THEME_PREFERENCE)[keyof typeof THEME_PREFERENCE]

export const THEME_PREFERENCES: readonly ThemePreference[] = Object.values(THEME_PREFERENCE)

export const THEME_STORAGE_KEY = 'dojo-theme'
export const LIGHT_MEDIA_QUERY = '(prefers-color-scheme: light)'
export const THEME_ATTRIBUTE = 'data-theme'
export const THEME_META_SELECTOR = 'meta[name="theme-color"]'

export const THEME_META_COLORS: Record<ResolvedTheme, string> = {
  [RESOLVED_THEME.DARK]: '#0f172a',
  [RESOLVED_THEME.LIGHT]: '#f1f5f9',
}

export function isThemePreference(value: unknown): value is ThemePreference {
  return THEME_PREFERENCES.some((preference) => preference === value)
}

export function resolveTheme(preference: ThemePreference, prefersLight: boolean): ResolvedTheme {
  if (preference !== THEME_PREFERENCE.SYSTEM) return preference
  return prefersLight ? RESOLVED_THEME.LIGHT : RESOLVED_THEME.DARK
}
