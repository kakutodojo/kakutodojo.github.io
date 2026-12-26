import type { ComponentProps } from 'react'
import { BackLink, PageNavigation } from '@/components/page-navigation'
import { GameList } from '@/features/training/components/game-list'
import { usePageTitle } from '@/lib/use-page-title'

type GameSelectionPageProps = ComponentProps<typeof GameList> & {
  title: string
  message: string
}

export function GameSelectionPage({ title, message, ...list }: GameSelectionPageProps) {
  usePageTitle(title)

  return (
    <main className="dojo">
      <PageNavigation><BackLink to="/">Back to the dojo</BackLink></PageNavigation>
      <p className="eyebrow">{title}</p>
      <h1>Select your game</h1>
      <p className="message">{message}</p>
      <GameList {...list} />
    </main>
  )
}
