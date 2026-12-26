export const LOCALE: { readonly EN: 'en'; readonly RU: 'ru' }
export type Locale = typeof LOCALE[keyof typeof LOCALE]
export const LOCALES: readonly Locale[]
export const DEFAULT_LOCALE: typeof LOCALE.EN
