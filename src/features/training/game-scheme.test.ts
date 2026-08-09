import { describe, expect, it } from 'vitest'
import { getGameConfigPath, getSchemeSettingsKey } from './game-scheme'
import { toGameId, toSchemeId } from './types'

describe('game scheme helpers', () => {
  it('creates the persisted scheme key and playback config path', () => {
    expect(getSchemeSettingsKey(toGameId('sf6'), toSchemeId('classic'))).toBe('sf6-classic')
    expect(getGameConfigPath(toGameId('sf6'), toSchemeId('classic'))).toBe('configs\\dojo-sf6-classic.json')
  })
})
