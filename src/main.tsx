import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createRouter, RouterProvider } from '@tanstack/react-router'
import { routeTree } from './routeTree.gen'
import './styles.css'

const BASE_PATH = import.meta.env.BASE_URL === '/' ? '/' : import.meta.env.BASE_URL.replace(/\/$/, '')
const ROUTER = createRouter({ routeTree, basepath: BASE_PATH, search: { strict: true } })

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof ROUTER
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={ROUTER} />
  </StrictMode>,
)
