import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { BackLink, PageNavigation } from '@/components/page-navigation'
import { usePageTitle } from '@/lib/use-page-title'
import { useInputTrainer } from './input-trainer-context'

type TrainerLayoutProps = {
  title: string
  message: string
  isPicker?: boolean
  isCustomize?: boolean
  showsSettingsLink?: boolean
  drillId?: string
  headerAction?: ReactNode
  children: ReactNode
}

export function TrainerLayout({ title, message, isPicker = false, isCustomize = false, showsSettingsLink = true, drillId, headerAction, children }: TrainerLayoutProps) {
  const { game, exercises, search } = useInputTrainer()
  usePageTitle(`${title} · ${game.shortName}`)
  const { returnDrill, returnToOptions, ...drillSearch } = search

  const getBackLink = () => {
    if (isPicker) return <BackLink to="/input">Change game</BackLink>
    const returnExercise = showsSettingsLink || !exercises.some(({ id }) => id === returnDrill) ? undefined : returnDrill
    const exerciseId = isCustomize ? drillId : returnExercise
    if (exerciseId === undefined) return <BackLink to="/input/$gameId" params={{ gameId: game.id }} search={{ scheme: search.scheme, side: search.side }}>All exercises</BackLink>
    const backToOptions = returnExercise !== undefined && returnToOptions
    const to = backToOptions ? '/input/$gameId/$exerciseId/customize' : '/input/$gameId/$exerciseId'
    return <BackLink to={to} params={{ gameId: game.id, exerciseId }} search={drillSearch}>{backToOptions ? 'Back to drill options' : 'Back to drill'}</BackLink>
  }

  return <main className="dojo training-page trainer-page">
    <PageNavigation>
      {getBackLink()}
      {showsSettingsLink && <div className="trainer-nav-actions">
        {headerAction}
        <Link to="/input/$gameId/settings" params={{ gameId: game.id }} search={drillId === undefined
          ? { scheme: search.scheme, side: search.side }
          : { ...drillSearch, returnDrill: drillId, returnToOptions: isCustomize || undefined }} className="trainer-header-link" aria-label="Trainer settings">
          <span aria-hidden="true">⚙</span> Settings
        </Link>
      </div>}
    </PageNavigation>
    <header className="trainer-title">
      <p className="eyebrow">{game.name}</p>
      <h1>{title}</h1>
      <p className="message">{message}</p>
    </header>
    {children}
  </main>
}
