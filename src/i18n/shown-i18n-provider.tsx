import { I18nProvider } from '@lingui/react'
import type { ReactNode } from 'react'
import { useShownI18n } from './use-locale'

export function ShownI18nProvider({ children }: { children: ReactNode }) {
  return <I18nProvider i18n={useShownI18n()}>{children}</I18nProvider>
}
