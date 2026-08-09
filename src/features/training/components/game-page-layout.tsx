import type { ReactNode } from 'react'
import { useGameRoute } from './game-route-context'
import { TrainingHeader } from './training-header'

type GamePageLayoutProps = {
  settingsOnly?: boolean
  children: ReactNode
}

export function GamePageLayout({ settingsOnly = false, children }: GamePageLayoutProps) {
  const { game } = useGameRoute()

  return (
    <main className={settingsOnly ? 'dojo training-page settings-page' : 'dojo training-page'}>
      <TrainingHeader game={game} settingsOnly={settingsOnly} />
      <section className="generator" aria-label={`${game.name} ${settingsOnly ? 'settings' : 'generator setup'}`}>
        {children}
      </section>
    </main>
  )
}
