import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { isRecord } from '@/engine'
import { isLocale, type Locale } from '@/i18n/locale'

const LOCALE_STORAGE_KEY = 'dojo-locale'

type LocaleStore = {
  chosenLocale?: Locale
  setLocale: (locale: Locale) => void
}

export const useLocaleStore = create<LocaleStore>()(persist((set) => ({
  chosenLocale: undefined,
  setLocale: (locale) => set({ chosenLocale: locale }),
}), {
  name: LOCALE_STORAGE_KEY,
  merge: (saved, current) => isRecord(saved) && isLocale(saved.chosenLocale) ? { ...current, chosenLocale: saved.chosenLocale } : current,
}))
