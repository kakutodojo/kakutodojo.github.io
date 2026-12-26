import type { I18n } from '@lingui/core'
import { useLingui } from '@lingui/react'
import { create } from 'zustand'
import { useLocaleStore } from '@/store/locale-store'
import { DEFAULT_LOCALE, detectLocale, LOCALE_NAMES, type Locale } from './locale'
import { DEFAULT_I18N, loadI18n } from './messages'

const BROWSER_LOCALE = detectLocale(globalThis.window?.navigator.languages ?? [])

const useShownLocale = create<{ locale: Locale; i18n: I18n; failedLocale?: Locale }>(() => ({ locale: DEFAULT_LOCALE, i18n: DEFAULT_I18N }))

function getWantedLocale(): Locale {
  return useLocaleStore.getState().chosenLocale ?? BROWSER_LOCALE
}

export async function showWantedLocale(): Promise<void> {
  const locale = getWantedLocale()
  useShownLocale.setState({ failedLocale: undefined })
  try {
    const i18n = await loadI18n(locale)
    if (locale === getWantedLocale()) useShownLocale.setState({ locale, i18n, failedLocale: undefined })
  } catch (error) {
    console.error(error)
    if (locale === getWantedLocale()) useShownLocale.setState({ failedLocale: locale })
  }
}

export function chooseLocale(locale: Locale) {
  try {
    useLocaleStore.getState().setLocale(locale)
  } catch (error) {
    // Zustand updates state before saving.
    console.error(error)
  }
  void showWantedLocale()
}

export function useSelectedLocale(): Locale {
  const wantedLocale = useLocaleStore((state) => state.chosenLocale) ?? BROWSER_LOCALE
  const { locale, failedLocale } = useShownLocale()
  // Revert the selection so the user can retry.
  return wantedLocale === failedLocale ? locale : wantedLocale
}

export function useLocale(): Locale {
  return useShownLocale(({ locale }) => locale)
}

export function useShownI18n(): I18n {
  return useShownLocale(({ i18n }) => i18n)
}

export function useLanguageError(): string | undefined {
  const { i18n } = useLingui()
  const failedLocale = useShownLocale((state) => state.failedLocale)
  if (failedLocale === undefined) return undefined
  const language = LOCALE_NAMES[failedLocale]
  return i18n.t('language.loadFailed', { language })
}
