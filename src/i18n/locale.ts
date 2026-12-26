import { DEFAULT_LOCALE, LOCALE, LOCALES, type Locale } from '@/lib/locales.js'

export { DEFAULT_LOCALE, LOCALE, LOCALES, type Locale } from '@/lib/locales.js'

export const LOCALE_NAMES: Readonly<Record<Locale, string>> = {
  [LOCALE.EN]: 'English',
  [LOCALE.RU]: 'Русский',
}

export function isLocale(value: unknown): value is Locale {
  return LOCALES.some((locale) => locale === value)
}

export function detectLocale(languages: readonly string[]): Locale {
  return languages.map((language) => language.toLowerCase().split('-')[0]).find((language) => isLocale(language)) ?? DEFAULT_LOCALE
}
