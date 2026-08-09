import { useEffect } from 'react'

function getGameStylesheetUrl(gameId: string) {
  return `${import.meta.env.BASE_URL}game-styles/${gameId}.css`
}

export function GameStylesheet({ gameId }: { gameId: string }) {
  const href = getGameStylesheetUrl(gameId)

  useEffect(() => {
    const stylesheet = document.createElement('link')
    stylesheet.rel = 'stylesheet'
    stylesheet.href = href
    document.head.append(stylesheet)

    return () => stylesheet.remove()
  }, [href])

  return null
}
