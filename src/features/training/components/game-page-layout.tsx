import { useLingui } from '@lingui/react'
import type { ReactNode } from 'react'
import { useGameRoute } from './game-route-context'
import { TrainingHeader } from './training-header'

type GamePageLayoutProps = {
  settingsOnly?: boolean
  children: ReactNode
}

export function GamePageLayout({ settingsOnly = false, children }: GamePageLayoutProps) {
  const { game } = useGameRoute()
  const { i18n } = useLingui()

  return (
    <main className={settingsOnly ? 'dojo training-page settings-page' : 'dojo training-page'}>
      <TrainingHeader game={game} settingsOnly={settingsOnly} />
      <section className="generator" aria-label={settingsOnly ? i18n.t('training.gameSettings.gameTitle', { game: game.name }) : i18n.t('training.setup.gameTitle', { game: game.name })}>
        {children}
      </section>
    </main>
  )
}
