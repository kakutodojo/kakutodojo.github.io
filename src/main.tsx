import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createRootRoute, createRoute, createRouter, Outlet, RouterProvider } from '@tanstack/react-router'
import { create } from 'zustand'
import './styles.css'

type DojoStore = {
  visits: number
  visit: () => void
}

const useDojoStore = create<DojoStore>((set) => ({
  visits: 0,
  visit: () => set((state) => ({ visits: state.visits + 1 })),
}))

function Layout() {
  return <Outlet />
}

function HomePage() {
  const { visits, visit } = useDojoStore()

  return (
    <main className="dojo">
      <p className="eyebrow">Welcome to the dojo</p>
      <h1>Hello Dojo</h1>
      <p className="message">Your fighting skills will improve here.</p>
      <button type="button" onClick={visit}>
        Train{visits > 0 ? ` (${visits})` : ''}
      </button>
    </main>
  )
}

const rootRoute = createRootRoute({ component: Layout })
const indexRoute = createRoute({ getParentRoute: () => rootRoute, path: '/', component: HomePage })
const routeTree = rootRoute.addChildren([indexRoute])
const router = createRouter({ routeTree })

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
