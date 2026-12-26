import { Trans, useLingui } from '@lingui/react'
import { MessagePage } from '@/components/message-page'
import { BackLink } from '@/components/page-navigation'

function DojoLink() {
  return <BackLink to="/"><Trans id="common.backToDojo" /></BackLink>
}

export function NotFoundPage() {
  const { i18n } = useLingui()
  return <MessagePage title={i18n.t('common.pageNotFound')} backLink={<DojoLink />}>
    <Trans id="common.pageNotFoundHelp" />
  </MessagePage>
}

export function PageErrorPage() {
  const { i18n } = useLingui()
  return <MessagePage title={i18n.t('common.pageError')} backLink={<DojoLink />}>
    <Trans id="common.pageErrorHelp" />
  </MessagePage>
}
