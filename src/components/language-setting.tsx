import { Trans } from '@lingui/react'
import { isLocale, LOCALE_NAMES, LOCALES } from '@/i18n/locale'
import { chooseLocale, useSelectedLocale } from '@/i18n/use-locale'

export function LanguageSetting() {
  const locale = useSelectedLocale()

  return <label className="language-setting">
    <Trans id="language.title" />
    <select value={locale} onChange={({ target }) => { if (isLocale(target.value)) chooseLocale(target.value) }}>
      {LOCALES.map((id) => <option key={id} value={id} lang={id}>{LOCALE_NAMES[id]}</option>)}
    </select>
  </label>
}
