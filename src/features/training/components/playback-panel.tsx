import { useState } from 'react'
import { getDefaultSections } from '../playback-generation'
import { requestPlaybackDownload } from '../playback-download'
import { importPlayback } from '../playback-file'
import { useAutoResizeTextarea } from '../use-auto-resize-textarea'
import type { Game, InputHistoryOrder, InputScheme, InputSection, PlayerSide } from '../types'
import { PlaybackHistory } from './playback-history'

type PlaybackPanelProps = {
  playback: PlaybackPanelPlayback
  context: PlaybackPanelContext
  actions: PlaybackPanelActions
}

type PlaybackPanelPlayback = {
  configPath: string
  generatedPlayback: string
  sections: InputSection[]
  playbackError?: string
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
  const [uploadError, setUploadError] = useState<string>()
  const playbackTextareaRef = useAutoResizeTextarea(playback.generatedPlayback)

  const loadPlayback = async (file: File) => {
    try {
      const sections = importPlayback(await file.text(), playback.configPath, context.game.name, context.scheme.name)
      actions.onSectionsChange(() => sections)
      setUploadError(undefined)
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : 'The playback file could not be read.')
    }
  }

  return (
    <div className="playback-config">
      <strong>Eddieinput playback</strong>
      {playback.playbackError ? <p className="playback-error">Playback cannot be generated. {playback.playbackError}</p>
        : <><PlaybackHistory gameId={context.game.id} scheme={context.scheme} sections={playback.sections} macros={context.macros} side={context.side} order={context.inputHistoryOrder} /><textarea ref={playbackTextareaRef} aria-label="Eddieinput playback" readOnly rows={1} value={playback.generatedPlayback} /></>}
      <div className="playback-actions">
        {!playback.playbackError && <button className="save-config" type="button" onClick={() => requestPlaybackDownload(context.game.id, playback.generatedPlayback)}>Save playback</button>}
        <div className="upload-config">
          <label className="save-config">
            Load playback
            <input type="file" accept=".txt,text/plain" onChange={async (event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (file) await loadPlayback(file)
            }} />
          </label>
          {uploadError && <p className="upload-error">{uploadError}</p>}
        </div>
        <button className="save-config" type="button" onClick={() => actions.onSectionsChange(getDefaultSections)}>Clear</button>
      </div>
    </div>
  )
}
