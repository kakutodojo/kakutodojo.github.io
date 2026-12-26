import { setupI18n, type I18n, type Messages } from '@lingui/core'
import { DEFAULT_LOCALE, LOCALE, type Locale } from './locale'
import { messages as en } from './locales/en.po'

const LOADERS: Readonly<Record<Locale, () => Promise<Messages>>> = {
  [LOCALE.EN]: () => Promise.resolve(en),
  [LOCALE.RU]: () => import('./locales/ru.po').then(({ messages }) => messages),
}

function createI18n(locale: Locale, messages: Messages): I18n {
  return setupI18n({ locale, messages: { [locale]: messages } })
}

export const DEFAULT_I18N = createI18n(DEFAULT_LOCALE, en)

export async function loadI18n(locale: Locale): Promise<I18n> {
  return locale === DEFAULT_LOCALE ? DEFAULT_I18N : createI18n(locale, await LOADERS[locale]())
}
