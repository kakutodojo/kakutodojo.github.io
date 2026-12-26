import { Trans, useLingui } from '@lingui/react'
import { Link } from '@tanstack/react-router'
import { AppSettingsLink } from '@/components/app-settings-link'
import { PageNavigation } from '@/components/page-navigation'
import { usePageTitle } from '@/lib/use-page-title'

export function HomePage() {
  const { i18n } = useLingui()
  usePageTitle()

  return (
    <main className="dojo">
      <PageNavigation><AppSettingsLink /></PageNavigation>
      <p className="eyebrow"><Trans id="home.welcome" /></p>
      <h1>Kakuto Dojo</h1>
      <p className="message"><Trans id="home.help" /></p>
      <nav className="choices" aria-label={i18n.t('home.options')}>
        <Link to="/training" className="choice">
          <span className="choice-title"><Trans id="common.trainingSetup" /></span>
          <span><Trans id="home.setupHelp" /></span>
          <span className="choice-action"><Trans id="home.startSetup" /> →</span>
        </Link>
        <Link to="/input" className="choice">
          <span className="choice-title"><Trans id="common.inputPractice" /></span>
          <span><Trans id="home.inputPracticeHelp" /></span>
          <span className="choice-action"><Trans id="home.startPractice" /> →</span>
        </Link>
      </nav>
    </main>
  )
}
