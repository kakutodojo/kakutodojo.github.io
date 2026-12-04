import { useMemo, useState, type ComponentType } from 'react'
import { DEFAULT_FRAMES_PER_SECOND, EMPTY_PREVIEW_LABEL } from '../constants'
import { getParseErrorMessage } from '../input-actions'
import { getSequenceGraphItems } from '../input-graph'
import { getSequenceSource } from '../playback-preview'
import type { InputHistoryOrder, InputScheme, PlayerSide } from '../types'
import { CollapsiblePanel } from './collapsible-panel'
import { CompactInputView, getCompactInputResult } from './compact-input-view'
import { InputGraphView } from './input-graph-view'
import { InputHistory } from './input-history'
import { COMPACT_INPUTS_LABEL, PREVIEW_LABEL, PREVIEW_MODE, PreviewModeToggle } from './preview-mode-toggle'

type SequenceViewProps = {
  gameId: string
  source: string
  title?: string
  loops: number
  scheme: InputScheme
  macros: Record<string, string>
  side: PlayerSide
  order: InputHistoryOrder
  fps: number
}

type SequencePreviewProps = Omit<SequenceViewProps, 'loops' | 'fps'> & {
  loops?: number
  fps?: number
  invalid?: boolean
  defaultOpen?: boolean
}

const SEQUENCE_PREVIEW_VIEWS = {
  [PREVIEW_MODE.full]: SequenceHistoryPreview,
  [PREVIEW_MODE.compact]: SequenceCompactPreview,
  [PREVIEW_MODE.graph]: SequenceGraphPreview,
} as const satisfies Record<string, ComponentType<SequenceViewProps>>

type SequencePreviewMode = keyof typeof SEQUENCE_PREVIEW_VIEWS

const SEQUENCE_PREVIEW_MODES = Object.keys(SEQUENCE_PREVIEW_VIEWS) as SequencePreviewMode[]

export function SequencePreview({ loops = 1, fps = DEFAULT_FRAMES_PER_SECOND, invalid = false, defaultOpen = false, ...viewProps }: SequencePreviewProps) {
  const [mode, setMode] = useState<SequencePreviewMode>(PREVIEW_MODE.full)
  const View = SEQUENCE_PREVIEW_VIEWS[mode]

  return <CollapsiblePanel className={`sequence-preview${invalid ? ' sequence-preview-invalid' : ''}`} summary={PREVIEW_LABEL} defaultOpen={defaultOpen}>
    {(isOpen) => <div className="sequence-preview-content">
      <PreviewModeToggle mode={mode} onModeChange={setMode} modes={SEQUENCE_PREVIEW_MODES} />
      {isOpen && <View {...viewProps} loops={loops} fps={fps} />}
    </div>}
  </CollapsiblePanel>
}

function SequenceHistoryPreview({ gameId, source, loops, scheme, macros, side, order, fps }: SequenceViewProps) {
  const previewSource = useMemo(() => getSequenceSource(source, loops), [loops, source])
  return <InputHistory gameId={gameId} source={previewSource} scheme={scheme} macros={macros} side={side} order={order} fps={fps} showHeading={false} />
}

function SequenceCompactPreview({ gameId, source, title, loops, scheme, macros, side }: SequenceViewProps) {
  const result = useMemo(() => getCompactInputResult(source, scheme, macros), [macros, scheme, source])
  if (!source || loops < 1 || (result.groups.length === 0 && !result.error)) {
    return <div className="preview-compact-content"><p className="input-empty">{EMPTY_PREVIEW_LABEL}</p></div>
  }
  return <div className="preview-compact-content">
    {Array.from({ length: loops }, (_, index) => <CompactInputView
      key={index}
      gameId={gameId}
      scheme={scheme}
      side={side}
      result={result}
      ariaLabel={COMPACT_INPUTS_LABEL}
      title={title}
    />)}
  </div>
}

function SequenceGraphPreview({ gameId, source, title, loops, scheme, macros, side }: SequenceViewProps) {
  const graphResult = useMemo(() => {
    try {
      return { items: getSequenceGraphItems(source, loops, scheme, macros) }
    } catch (parseError) {
      return { items: [], error: getParseErrorMessage(parseError) }
    }
  }, [loops, macros, scheme, source])
  return <div className="preview-graph-content" title={title}>
    <InputGraphView
      gameId={gameId}
      scheme={scheme}
      side={side}
      items={graphResult.items}
      error={graphResult.error}
      emptyLabel={EMPTY_PREVIEW_LABEL}
    />
  </div>
}
