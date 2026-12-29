import { Trans, useLingui } from '@lingui/react'
import { LanguageSetting } from '@/components/language-setting'
import { BackLink, PageNavigation } from '@/components/page-navigation'
import { ThemeSetting } from '@/components/theme-setting'
import { usePageTitle } from '@/lib/use-page-title'

export function AppSettingsPage() {
  const { i18n } = useLingui()
  usePageTitle(i18n.t('common.settings'))

  return <main className="dojo training-page">
    <PageNavigation><BackLink to="/"><Trans id="common.backToDojo" /></BackLink></PageNavigation>
    <header className="training-header">
      <h1><Trans id="common.settings" /></h1>
      <p className="message"><Trans id="appSettings.help" /></p>
    </header>
    <section className="generator" aria-label={i18n.t('common.settings')}><LanguageSetting /><ThemeSetting /></section>
  </main>
}
