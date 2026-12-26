import type { InputExercise } from '@/features/training/types'

export const DRILL_VIEW = {
  CONTROLLER: 'controller',
  HISTORY: 'history',
  INSPECTOR: 'inspector',
} as const

export type DrillView = typeof DRILL_VIEW[keyof typeof DRILL_VIEW]

export const DRILL_VIEWS: readonly DrillView[] = Object.values(DRILL_VIEW)

export function isDrillView(value: unknown): value is DrillView {
  return DRILL_VIEWS.some((view) => view === value)
}

export function getDefaultDrillViews({ views }: Pick<InputExercise, 'views'>): readonly DrillView[] {
  return views ? views.filter((view) => isDrillView(view)) : DRILL_VIEWS
}
