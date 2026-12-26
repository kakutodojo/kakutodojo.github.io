import type { ReactNode } from 'react'
import { usePageTitle } from '@/lib/use-page-title'
import { AppSettingsLink } from './app-settings-link'
import { PageNavigation } from './page-navigation'

export function MessagePage({ title, backLink, children }: { title: string; backLink: ReactNode; children: ReactNode }) {
  usePageTitle(title)
  return <main className="dojo message-page">
    <PageNavigation>{backLink}<AppSettingsLink /></PageNavigation>
    <h1>{title}</h1>
    <p className="message">{children}</p>
  </main>
}
