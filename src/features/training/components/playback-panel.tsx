import { useMemo, useState } from 'react'
import { generatePlayback, getDefaultSections } from '../playback-generation'
import { getPlaybackDurationRange } from '../playback-duration'
import { requestPlaybackDownload } from '../playback-download'
import { importPlayback } from '../playback-file'
import { useAutoResizeTextarea } from '../use-auto-resize-textarea'
import type { Game, InputHistoryOrder, InputScheme, InputSection, PlayerSide } from '../types'
import { CollapsiblePanel } from './collapsible-panel'
import { DurationSummary } from './duration-summary'
import { PreviewPanel } from './preview-panel'

const PLAYBACK_FILE_LABEL = 'Eddieinput playback'

type PlaybackPanelProps = {
  playback: PlaybackPanelPlayback
  context: PlaybackPanelContext
  actions: PlaybackPanelActions
}

type PlaybackPanelPlayback = {
  configPath: string
  sections: InputSection[]
}

type PlaybackPanelContext = {
  game: Game
  scheme: InputScheme
  macros: Record<string, string>
  side: PlayerSide
  inputHistoryOrder: InputHistoryOrder
  fps: number
  unavailableActions: readonly string[]
}

type PlaybackPanelActions = {
  onSectionsChange: (update: (sections: InputSection[]) => InputSection[]) => void
}

export function PlaybackPanel({
  playback,
  context,
  actions,
}: PlaybackPanelProps) {
  const [playbackActionError, setPlaybackActionError] = useState<string>()
  const [isPlaybackFileOpen, setIsPlaybackFileOpen] = useState(false)
  const durationRange = useMemo(() => getPlaybackDurationRange(playback.sections, context.scheme, context.macros), [context.macros, context.scheme, playback.sections])
  const generatedPlayback = useMemo(() => (
    isPlaybackFileOpen ? generatePlayback(context.game, context.scheme, context.macros, playback.sections, context.unavailableActions) : undefined
  ), [context.game, context.macros, context.scheme, context.unavailableActions, isPlaybackFileOpen, playback.sections])
  const playbackTextareaRef = useAutoResizeTextarea(generatedPlayback?.generatedPlayback ?? '')

  const savePlayback = () => {
    const result = generatePlayback(context.game, context.scheme, context.macros, playback.sections, context.unavailableActions)
    if (result.playbackError) {
      setPlaybackActionError(`Playback cannot be generated. ${result.playbackError}`)
      return
    }
    setPlaybackActionError(undefined)
    requestPlaybackDownload(context.game.id, result.generatedPlayback)
  }

  const loadPlayback = async (file: File) => {
    try {
      const sections = importPlayback(await file.text(), playback.configPath, context.game.name, context.scheme.name)
      actions.onSectionsChange(() => sections)
      setPlaybackActionError(undefined)
    } catch (error) {
      setPlaybackActionError(error instanceof Error ? error.message : 'The playback file could not be read.')
    }
  }

  return (
    <div className="playback-config">
      <PreviewPanel gameId={context.game.id} scheme={context.scheme} sections={playback.sections} macros={context.macros} side={context.side} order={context.inputHistoryOrder} fps={context.fps} />
      <CollapsiblePanel className="playback-file" summary={<><span>{PLAYBACK_FILE_LABEL}</span><DurationSummary range={durationRange} fps={context.fps} /></>} defaultOpen={false} onOpenChange={setIsPlaybackFileOpen}>
        {generatedPlayback?.playbackError
          ? <p className="playback-error">Playback cannot be generated. {generatedPlayback.playbackError}</p>
          : <>
              {generatedPlayback?.playbackWarning && <p className="playback-error" role="status">{generatedPlayback.playbackWarning}</p>}
              <textarea ref={playbackTextareaRef} aria-label={PLAYBACK_FILE_LABEL} readOnly rows={1} value={generatedPlayback?.generatedPlayback ?? ''} />
            </>}
      </CollapsiblePanel>
      <div className="playback-actions">
        <button className="save-config" type="button" onClick={savePlayback}>Save playback</button>
        <div className="upload-config">
          <label className="save-config">
            Load playback
            <input type="file" accept=".txt,text/plain" onChange={async (event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (file) await loadPlayback(file)
            }} />
          </label>
          {playbackActionError && <p className="upload-error">{playbackActionError}</p>}
        </div>
        <button className="save-config" type="button" onClick={() => actions.onSectionsChange(getDefaultSections)}>Clear</button>
      </div>
    </div>
  )
}
