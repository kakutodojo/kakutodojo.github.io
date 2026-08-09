import { useEffect } from 'react'

const APPLICATION_TITLE = 'Kakuto Dojo'

export function usePageTitle(pageTitle?: string) {
  useEffect(() => {
    document.title = pageTitle ? `${pageTitle} · ${APPLICATION_TITLE}` : APPLICATION_TITLE
  }, [pageTitle])
}
