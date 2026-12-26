import type { InputExercise } from '@/features/training/types'

export const DRILL_VIEW = {
  CONTROLLER: 'controller',
  HISTORY: 'history',
  INSPECTOR: 'inspector',
} as const

export type DrillView = typeof DRILL_VIEW[keyof typeof DRILL_VIEW]

export const DRILL_VIEW_LABELS: Readonly<Record<DrillView, string>> = {
  [DRILL_VIEW.CONTROLLER]: 'Controller',
  [DRILL_VIEW.HISTORY]: 'Input history',
  [DRILL_VIEW.INSPECTOR]: 'Attempt inspector',
}

export const DRILL_VIEWS: readonly DrillView[] = Object.values(DRILL_VIEW)

export function isDrillView(value: unknown): value is DrillView {
  return typeof value === 'string' && Object.hasOwn(DRILL_VIEW_LABELS, value)
}

export function getDefaultDrillViews({ views }: Pick<InputExercise, 'views'>): readonly DrillView[] {
  return views ? views.filter((view) => isDrillView(view)) : DRILL_VIEWS
}
