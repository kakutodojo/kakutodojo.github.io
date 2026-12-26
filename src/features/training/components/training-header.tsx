import { Trans, useLingui } from '@lingui/react'
import { BackLink, PageNavigation } from '@/components/page-navigation'
import type { Game } from '../types'
import { SettingsLink } from './settings-link'

type TrainingHeaderProps = {
  game: Game
  settingsOnly: boolean
}

export function TrainingHeader({ game, settingsOnly }: TrainingHeaderProps) {
  const { i18n } = useLingui()
  return (
    <>
      <PageNavigation>
        {settingsOnly
          ? <BackLink to="/training/$gameId" params={{ gameId: game.id }}><Trans id="training.header.backToTraining" /></BackLink>
          : <BackLink to="/training"><Trans id="common.changeGame" /></BackLink>}
        <div className="training-header-actions">
          {!settingsOnly && <SettingsLink gameId={game.id} label={i18n.t('training.header.gameSettings')} />}
          <a className="eddienput-link" href="https://github.com/nirgoren/Eddienput" target="_blank" rel="noreferrer">Eddienput ↗</a>
        </div>
      </PageNavigation>
      <header className="training-header">
        <p className="eyebrow">{game.name}</p>
        <h1>{settingsOnly ? i18n.t('training.header.gameSettings') : i18n.t('training.header.generator')}</h1>
        <p className="message">{settingsOnly ? i18n.t('training.header.settingsHelp') : i18n.t('training.header.setupHelp')}</p>
      </header>
    </>
  )
}
