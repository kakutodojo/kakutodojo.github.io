import { Trans } from '@lingui/react'
import { useMemo } from 'react'
import { stringifyEddienputConfig } from '@/lib/eddieinput-config-generation.js'
import { downloadGameConfig } from '../game-config-download'
import type { EddienputConfiguration, Game, InputScheme } from '../types'

type GameConfigActionsProps = {
  game: Game
  scheme: InputScheme
  configPath: string
  config: EddienputConfiguration
  onRestore: () => void
}

export function GameConfigActions({ game, scheme, configPath, config, onRestore }: GameConfigActionsProps) {
  const configJson = useMemo(() => stringifyEddienputConfig(config), [config])

  return <>
    <span className="config-path"><Trans id="training.config.path" /> <code>{configPath}</code></span>
    <div className="game-config-actions">
      <button className="save-config save-json-config" type="button" onClick={() => downloadGameConfig(game, scheme, config)}><Trans id="training.config.download" /></button>
      <button className="restore-scheme-settings" type="button" onClick={onRestore}><span aria-hidden="true">↺</span> <Trans id="training.config.restore" /></button>
    </div>
    <details className="game-config-json-preview">
      <summary><Trans id="training.config.preview" /></summary>
      <pre className="game-config-preview">{configJson}</pre>
    </details>
  </>
}
