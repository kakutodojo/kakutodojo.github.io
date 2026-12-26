import { Trans } from '@lingui/react'
import type { ReactNode } from 'react'
import { MessagePage } from '@/components/message-page'
import { BackLink } from '@/components/page-navigation'

export function UnavailableGamePage({ title, children, backTo }: { title: string; children: ReactNode; backTo: '/input' | '/training' }) {
  return <MessagePage title={title} backLink={<BackLink to={backTo}><Trans id="common.changeGame" /></BackLink>}>{children}</MessagePage>
}
