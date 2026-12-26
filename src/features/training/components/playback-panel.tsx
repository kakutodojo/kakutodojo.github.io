import type { I18n } from '@lingui/core'
import { Trans, useLingui } from '@lingui/react'
import { useMemo, useState } from 'react'
import { generatePlayback, getDefaultSections } from '../playback-generation'
import { getPlaybackDurationRange } from '../playback-duration'
import { requestPlaybackDownload } from '../playback-download'
import { getParseErrorMessage } from '@/lib/translated-error'
import { importPlayback, readPlaybackFile } from '../playback-file'
import { describePlaybackError, describePlaybackWarning } from '../playback-problem-text'
import { useAutoResizeTextarea } from '../use-auto-resize-textarea'
import type { Game, InputHistoryOrder, InputScheme, InputSection, PlayerSide } from '../types'
import { CollapsiblePanel } from './collapsible-panel'
import { DurationSummary } from './duration-summary'
import { PreviewPanel } from './preview-panel'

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
  const { i18n } = useLingui()
  const [actionError, setActionError] = useState<{ describe: (i18n: I18n) => string }>()
  const [isPlaybackFileOpen, setIsPlaybackFileOpen] = useState(false)
  const durationRange = useMemo(() => getPlaybackDurationRange(playback.sections, context.scheme, context.macros), [context.macros, context.scheme, playback.sections])
  const generatedPlayback = useMemo(() => (
    isPlaybackFileOpen ? generatePlayback(context.game, context.scheme, context.macros, playback.sections, context.unavailableActions) : undefined
  ), [context.game, context.macros, context.scheme, context.unavailableActions, isPlaybackFileOpen, playback.sections])
  const playbackTextareaRef = useAutoResizeTextarea(generatedPlayback?.generatedPlayback ?? '')

  const savePlayback = () => {
    const result = generatePlayback(context.game, context.scheme, context.macros, playback.sections, context.unavailableActions)
    const { playbackError } = result
    if (playbackError) {
      setActionError({ describe: (current) => describePlaybackError(playbackError, current) })
      return
    }
    setActionError(undefined)
    requestPlaybackDownload(context.game.id, result.generatedPlayback, i18n.t('training.playback.chooseFileName'))
  }

  const loadPlayback = async (file: File) => {
    try {
      const sections = importPlayback(await readPlaybackFile(file), playback.configPath)
      actions.onSectionsChange(() => sections)
      setActionError(undefined)
    } catch (error) {
      setActionError({ describe: (current) => getParseErrorMessage(error, current) })
    }
  }

  return (
    <div className="playback-config">
      <PreviewPanel gameId={context.game.id} scheme={context.scheme} sections={playback.sections} macros={context.macros} side={context.side} order={context.inputHistoryOrder} fps={context.fps} />
      <CollapsiblePanel className="playback-file" summary={<><span><Trans id="training.playback.title" /></span><DurationSummary range={durationRange} fps={context.fps} /></>} defaultOpen={false} onOpenChange={setIsPlaybackFileOpen}>
        {generatedPlayback?.playbackError
          ? <p className="playback-error">{describePlaybackError(generatedPlayback.playbackError, i18n)}</p>
          : <>
              {generatedPlayback?.playbackWarning && <p className="playback-error" role="status">{describePlaybackWarning(generatedPlayback.playbackWarning, i18n)}</p>}
              <textarea ref={playbackTextareaRef} aria-label={i18n.t('training.playback.title')} readOnly rows={1} value={generatedPlayback?.generatedPlayback ?? ''} />
            </>}
      </CollapsiblePanel>
      <div className="playback-actions">
        <button className="save-config" type="button" onClick={savePlayback}><Trans id="training.playback.save" /></button>
        <div className="upload-config">
          <label className="save-config">
            <Trans id="training.playback.load" />
            <input type="file" accept=".txt,text/plain" onChange={async (event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (file) await loadPlayback(file)
            }} />
          </label>
          {actionError && <p className="upload-error">{actionError.describe(i18n)}</p>}
        </div>
        <button className="save-config" type="button" onClick={() => actions.onSectionsChange(getDefaultSections)}><Trans id="training.playback.clear" /></button>
      </div>
    </div>
  )
}
