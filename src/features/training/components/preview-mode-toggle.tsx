import { msg } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react'

export const PREVIEW_MODE = {
  compact: 'compact',
  graph: 'graph',
  schema: 'schema',
  full: 'full',
} as const

export type PreviewMode = typeof PREVIEW_MODE[keyof typeof PREVIEW_MODE]

const MODE_LABELS = {
  [PREVIEW_MODE.compact]: msg({ id: 'training.previewMode.compact' }),
  [PREVIEW_MODE.graph]: msg({ id: 'training.previewMode.graph' }),
  [PREVIEW_MODE.schema]: msg({ id: 'training.previewMode.schema' }),
  [PREVIEW_MODE.full]: msg({ id: 'training.previewMode.full' }),
}

const MODE_DESCRIPTIONS = {
  [PREVIEW_MODE.compact]: msg({ id: 'training.previewMode.compactHelp' }),
  [PREVIEW_MODE.graph]: msg({ id: 'training.previewMode.graphHelp' }),
  [PREVIEW_MODE.schema]: msg({ id: 'training.previewMode.schemaHelp' }),
  [PREVIEW_MODE.full]: msg({ id: 'training.previewMode.fullHelp' }),
}

type PreviewModeToggleProps<Mode extends PreviewMode> = {
  mode: Mode
  onModeChange: (mode: Mode) => void
  modes: readonly Mode[]
}

export function PreviewModeToggle<Mode extends PreviewMode>({ mode, onModeChange, modes }: PreviewModeToggleProps<Mode>) {
  const { i18n } = useLingui()

  return <div className="segmented-control preview-mode" role="group" aria-label={i18n.t('training.previewMode.title')}>
    <span className="segmented-label" aria-hidden="true"><Trans id="training.previewMode.view" /></span>
    {modes.map((id) => <button
      key={id}
      className="segmented-option"
      type="button"
      title={i18n.t(MODE_DESCRIPTIONS[id])}
      aria-pressed={mode === id}
      onClick={() => onModeChange(id)}
    >{i18n.t(MODE_LABELS[id])}</button>)}
  </div>
}
