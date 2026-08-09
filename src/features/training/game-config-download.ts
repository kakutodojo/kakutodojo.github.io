import type { EddienputConfig, Game, InputScheme } from './types'

const JSON_INDENTATION = 2

export function downloadGameConfig(game: Game, scheme: InputScheme, config: EddienputConfig) {
  const file = new Blob([`${JSON.stringify(config, null, JSON_INDENTATION)}\n`], { type: 'application/json' })
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = `dojo-${game.id}-${scheme.id}.json`
  link.click()
  URL.revokeObjectURL(url)
}
