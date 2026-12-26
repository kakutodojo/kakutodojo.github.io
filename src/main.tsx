import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createRouter, RouterProvider } from '@tanstack/react-router'
import { ShownI18nProvider } from './i18n/shown-i18n-provider'
import { showWantedLocale } from './i18n/use-locale'
import { NotFoundPage, PageErrorPage } from './pages/router-fallback-pages'
import { routeTree } from './routeTree.gen'
import './styles.css'

const BASE_PATH = import.meta.env.BASE_URL === '/' ? '/' : import.meta.env.BASE_URL.replace(/\/$/, '')
const STARTUP_LANGUAGE_TIMEOUT_MS = 1000
const ROUTER = createRouter({
  routeTree,
  basepath: BASE_PATH,
  search: { strict: true },
  defaultNotFoundComponent: NotFoundPage,
  defaultErrorComponent: PageErrorPage,
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof ROUTER
  }
}

const languageTimeout = new Promise<void>((resolve) => { setTimeout(resolve, STARTUP_LANGUAGE_TIMEOUT_MS) })

void Promise.race([showWantedLocale(), languageTimeout]).then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ShownI18nProvider>
        <RouterProvider router={ROUTER} />
      </ShownI18nProvider>
    </StrictMode>,
  )
})
