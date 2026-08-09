import { toSchemeSettingsKey, type SchemeSettingsKey, type GameId, type SchemeId } from './types'

export function getSchemeSettingsKey(gameId: GameId, schemeId: SchemeId): SchemeSettingsKey {
  return toSchemeSettingsKey(`${gameId}-${schemeId}`)
}

export function getGameConfigPath(gameId: GameId, schemeId: SchemeId) {
  return `configs\\dojo-${getSchemeSettingsKey(gameId, schemeId)}.json`
}
