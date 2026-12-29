import { Trans } from '@lingui/react'
import { createRootRoute, Outlet } from '@tanstack/react-router'
import { useEffect } from 'react'
import { useLanguageError, useLocale } from '@/i18n/use-locale'
import { applyTheme, useResolvedTheme } from '@/theme/use-theme'

function RootLayout() {
  const locale = useLocale()
  const languageError = useLanguageError()
  const resolvedTheme = useResolvedTheme()

  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])

  useEffect(() => {
    applyTheme(resolvedTheme)
  }, [resolvedTheme])

  return <>
    {languageError && <p className="language-error" role="alert">{languageError}</p>}
    <Outlet />
    <footer className="site-footer">
      <a href="https://github.com/kakutodojo/kakutodojo.github.io"><Trans id="common.sourceCode" /></a>
    </footer>
  </>
}

export const Route = createRootRoute({ component: RootLayout })
