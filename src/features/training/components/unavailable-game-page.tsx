import { BackLink, PageNavigation } from '@/components/page-navigation'
import { usePageTitle } from '@/lib/use-page-title'

export function UnavailableGamePage({ title, children, backTo }: { title: string; children: string; backTo: '/input' | '/training' }) {
  usePageTitle(title)
  return <main className="dojo unavailable-game">
    <PageNavigation><BackLink to={backTo}>Change game</BackLink></PageNavigation>
    <h1>{title}</h1>
    <p className="message">{children}</p>
  </main>
}
