export const PREVIEW_LABEL = 'Preview'
export const COMPACT_INPUTS_LABEL = 'Compact inputs'

export const PREVIEW_MODE = {
  compact: 'compact',
  graph: 'graph',
  schema: 'schema',
  full: 'full',
} as const

export type PreviewMode = typeof PREVIEW_MODE[keyof typeof PREVIEW_MODE]

type PreviewModeOption<Mode extends PreviewMode> = { id: Mode; label: string; description: string }

const PREVIEW_MODE_OPTIONS: Array<PreviewModeOption<PreviewMode>> = [
  { id: PREVIEW_MODE.full, label: 'Full', description: 'Frame-by-frame input history for the selected path' },
  { id: PREVIEW_MODE.compact, label: 'Compact', description: 'Selected inputs without frame timing' },
  { id: PREVIEW_MODE.graph, label: 'Graph', description: 'Selected path with waits and connections' },
  { id: PREVIEW_MODE.schema, label: 'Schema', description: 'All sections, loops, and branch options' },
]

type PreviewModeToggleProps<Mode extends PreviewMode> = {
  mode: Mode
  onModeChange: (mode: Mode) => void
  modes: readonly Mode[]
}

export function PreviewModeToggle<Mode extends PreviewMode>({ mode, onModeChange, modes }: PreviewModeToggleProps<Mode>) {
  const options = PREVIEW_MODE_OPTIONS.filter((option): option is PreviewModeOption<Mode> => (modes as readonly PreviewMode[]).includes(option.id))

  return <div className="segmented-control preview-mode" role="group" aria-label="Preview mode">
    <span className="segmented-label" aria-hidden="true">View</span>
    {options.map((option) => <button
      key={option.id}
      className="segmented-option"
      type="button"
      title={option.description}
      aria-pressed={mode === option.id}
      onClick={() => onModeChange(option.id)}
    >{option.label}</button>)}
  </div>
}
