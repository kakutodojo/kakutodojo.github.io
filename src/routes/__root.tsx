import { createRootRoute, Outlet } from '@tanstack/react-router'

function RootLayout() {
  return <>
    <Outlet />
    <footer className="site-footer">
      <a href="https://github.com/kakutodojo/kakutodojo.github.io">Source code (AGPL-3.0-or-later)</a>
    </footer>
  </>
}

export const Route = createRootRoute({ component: RootLayout })
