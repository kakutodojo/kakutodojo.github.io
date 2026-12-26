import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router'
import { renderToStaticMarkup } from 'react-dom/server'
import { ShownI18nProvider } from '@/i18n/shown-i18n-provider'
import { NotFoundPage, PageErrorPage } from '@/pages/router-fallback-pages'
import { routeTree } from '@/routeTree.gen'

export async function renderPage(path: string): Promise<string> {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
    search: { strict: true },
    defaultNotFoundComponent: NotFoundPage,
    defaultErrorComponent: PageErrorPage,
  })
  await router.load()
  return renderToStaticMarkup(<ShownI18nProvider><RouterProvider router={router} /></ShownI18nProvider>)
}
