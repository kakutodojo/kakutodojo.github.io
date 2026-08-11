import { useMemo, useState } from 'react'
import { generatePlayback, getDefaultSections } from '../playback-generation'
import { requestPlaybackDownload } from '../playback-download'
import { importPlayback } from '../playback-file'
import { useAutoResizeTextarea } from '../use-auto-resize-textarea'
import type { Game, InputHistoryOrder, InputScheme, InputSection, PlayerSide } from '../types'
import { CollapsiblePanel } from './collapsible-panel'
import { PlaybackHistory } from './playback-history'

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
  const generatedPlayback = useMemo(() => (
    isPlaybackFileOpen ? generatePlayback(context.game, context.scheme, context.macros, playback.sections) : undefined
  ), [context.game, context.macros, context.scheme, isPlaybackFileOpen, playback.sections])
  const playbackTextareaRef = useAutoResizeTextarea(generatedPlayback?.generatedPlayback ?? '')

  const savePlayback = () => {
    const result = generatePlayback(context.game, context.scheme, context.macros, playback.sections)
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
      <PlaybackHistory gameId={context.game.id} scheme={context.scheme} sections={playback.sections} macros={context.macros} side={context.side} order={context.inputHistoryOrder} defaultOpen={false} />
      <CollapsiblePanel className="playback-file" summary="Eddieinput playback" defaultOpen={false} onOpenChange={setIsPlaybackFileOpen}>
        {(isOpen) => isOpen && (generatedPlayback?.playbackError
          ? <p className="playback-error">Playback cannot be generated. {generatedPlayback.playbackError}</p>
          : <textarea ref={playbackTextareaRef} aria-label="Eddieinput playback" readOnly rows={1} value={generatedPlayback?.generatedPlayback ?? ''} />)}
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
