import { createFileRoute, Outlet } from '@tanstack/react-router'

function TrainingLayout() {
  return <Outlet />
}

export const Route = createFileRoute('/training')({ component: TrainingLayout })
