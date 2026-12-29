import type { MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react'
import { isThemePreference, THEME_PREFERENCE, THEME_PREFERENCES, type ThemePreference } from '@/theme/theme'
import { chooseTheme, useThemePreference } from '@/theme/use-theme'

const THEME_LABELS: Readonly<Record<ThemePreference, MessageDescriptor>> = {
  [THEME_PREFERENCE.SYSTEM]: msg({ id: 'theme.option.system' }),
  [THEME_PREFERENCE.LIGHT]: msg({ id: 'theme.option.light' }),
  [THEME_PREFERENCE.DARK]: msg({ id: 'theme.option.dark' }),
}

export function ThemeSetting() {
  const { i18n } = useLingui()
  const theme = useThemePreference()

  return <label className="setting-row">
    <Trans id="theme.title" />
    <select value={theme} onChange={({ target }) => { if (isThemePreference(target.value)) chooseTheme(target.value) }}>
      {THEME_PREFERENCES.map((id) => <option key={id} value={id}>{i18n.t(THEME_LABELS[id])}</option>)}
    </select>
  </label>
}
