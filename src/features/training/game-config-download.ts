import { stringifyEddienputConfig } from '../../lib/eddieinput-config-generation.js'
import type { EddienputConfiguration, Game, InputScheme } from './types'

export function downloadGameConfig(game: Game, scheme: InputScheme, config: EddienputConfiguration) {
  const file = new Blob([stringifyEddienputConfig(config)], { type: 'application/json' })
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = `dojo-${game.id}-${scheme.id}.json`
  link.click()
  URL.revokeObjectURL(url)
}
