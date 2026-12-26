import { Trans, useLingui } from '@lingui/react'
import { useMemo, useState, type ComponentType } from 'react'
import { useGeneratorStore } from '@/store/generator-store'
import { DEFAULT_FRAMES_PER_SECOND } from '../constants'
import { getInputGraphPath, getInputGraphSchema } from '../input-graph'
import { getPlaybackPreviewSegments } from '../playback-preview'
import type { InputHistoryOrder, InputScheme, InputSection, PlayerSide } from '../types'
import { CollapsiblePanel } from './collapsible-panel'
import { CompactInputView, getCompactInputResult } from './compact-input-view'
import { InputGraphView } from './input-graph-view'
import { InputSchemaView } from './input-schema-view'
import { useMixupSelections } from './mixup-selection-context'
import { PlaybackHistoryContent } from './playback-history-content'
import { PlaybackSelections } from './playback-selections'
import { PREVIEW_MODE, PreviewModeToggle, type PreviewMode } from './preview-mode-toggle'

type PreviewPanelProps = {
  gameId: string
  scheme: InputScheme
  sections: InputSection[]
  macros: Record<string, string>
  side: PlayerSide
  order: InputHistoryOrder
  fps?: number
  sectionNumberOffset?: number
  showSectionNumber?: boolean
  defaultOpen?: boolean
}

type PreviewViewProps = {
  gameId: string
  scheme: InputScheme
  macros: Record<string, string>
  side: PlayerSide
  sections: InputSection[]
  order: InputHistoryOrder
  fps: number
  highlightMixups: boolean
  sectionNumberOffset: number
}

const PREVIEW_VIEWS = {
  [PREVIEW_MODE.full]: PlaybackHistoryContent,
  [PREVIEW_MODE.compact]: CompactPreview,
  [PREVIEW_MODE.graph]: GraphPreview,
  [PREVIEW_MODE.schema]: SchemaPreview,
} as const satisfies Record<PreviewMode, ComponentType<PreviewViewProps>>

const PREVIEW_MODES = Object.keys(PREVIEW_VIEWS) as PreviewMode[]

export function PreviewPanel({ gameId, scheme, sections, macros, side, order, fps = DEFAULT_FRAMES_PER_SECOND, sectionNumberOffset = 0, showSectionNumber = true, defaultOpen = false }: PreviewPanelProps) {
  const { i18n } = useLingui()
  const highlightMixups = useGeneratorStore((state) => state.highlightMixups)
  const [mode, setMode] = useState<PreviewMode>(PREVIEW_MODE.full)
  const View = PREVIEW_VIEWS[mode]

  return <CollapsiblePanel className="playback-preview" summary={i18n.t('training.preview.title')} defaultOpen={defaultOpen}>
    {(isOpen) => <div className="playback-preview-content">
      <PreviewModeToggle mode={mode} onModeChange={setMode} modes={PREVIEW_MODES} />
      <PlaybackSelections sections={sections} sectionNumberOffset={sectionNumberOffset} showSectionNumber={showSectionNumber} />
      {isOpen && <View gameId={gameId} scheme={scheme} macros={macros} side={side} sections={sections} order={order} fps={fps} highlightMixups={highlightMixups} sectionNumberOffset={sectionNumberOffset} />}
    </div>}
  </CollapsiblePanel>
}

function CompactPreview({ gameId, scheme, macros, side, sections, highlightMixups }: PreviewViewProps) {
  const { i18n } = useLingui()
  const { selections } = useMixupSelections()
  const segments = useMemo(() => getPlaybackPreviewSegments(sections, selections, i18n)
    .filter((segment) => segment.source.trim())
    .map((segment) => ({ segment, result: getCompactInputResult(segment.source, scheme, macros) })), [macros, scheme, selections, sections, i18n])
  const hasCompactContent = segments.some(({ result }) => result.groups.length > 0 || result.error !== undefined)

  return <div className="preview-compact-content">
    {hasCompactContent
      ? segments.map(({ segment, result }, index) => <CompactInputView
          key={`${index}-${segment.source}`}
          gameId={gameId}
          scheme={scheme}
          side={side}
          result={result}
          ariaLabel={segment.mixupLabel ? i18n.t('training.preview.mixupCompactInputs', { mixup: segment.mixupLabel }) : i18n.t('training.preview.compactInputs')}
          title={segment.title ?? segment.mixupLabel}
          mixupLabel={segment.mixupLabel}
          highlightMixups={highlightMixups}
        />)
      : <p className="input-empty"><Trans id="training.preview.empty" /></p>}
  </div>
}

function GraphPreview({ gameId, scheme, macros, side, sections, highlightMixups }: PreviewViewProps) {
  const { i18n } = useLingui()
  const { selections } = useMixupSelections()
  const { items, error } = useMemo(() => {
    try {
      return { items: getInputGraphPath(sections, selections, scheme, macros, i18n) }
    } catch (parseError) {
      return { items: [], error: parseError }
    }
  }, [macros, scheme, selections, sections, i18n])

  return <div className="preview-graph-content">
    <InputGraphView
      gameId={gameId}
      scheme={scheme}
      side={side}
      items={items}
      highlightMixups={highlightMixups}
      error={error}
      emptyLabel={i18n.t('training.preview.empty')}
    />
  </div>
}

function SchemaPreview({ gameId, scheme, macros, side, sections, sectionNumberOffset }: PreviewViewProps) {
  const { i18n } = useLingui()
  const { selections } = useMixupSelections()
  const { schema, error } = useMemo(() => {
    try {
      return { schema: getInputGraphSchema(sections, selections, scheme, macros, i18n) }
    } catch (parseError) {
      return { schema: { sections: [] }, error: parseError }
    }
  }, [macros, scheme, selections, sections, i18n])

  return <div className="preview-graph-content">
    <InputSchemaView
      gameId={gameId}
      scheme={scheme}
      side={side}
      schema={schema}
      sectionNumberOffset={sectionNumberOffset}
      error={error}
      emptyLabel={i18n.t('training.preview.empty')}
    />
  </div>
}
