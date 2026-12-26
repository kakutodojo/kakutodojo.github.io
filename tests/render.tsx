import { I18nProvider } from '@lingui/react'
import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { DEFAULT_I18N } from '@/i18n/messages'

export function renderMarkup(element: ReactNode): string {
  return renderToStaticMarkup(<I18nProvider i18n={DEFAULT_I18N}>{element}</I18nProvider>)
}
