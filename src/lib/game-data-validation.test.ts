import { describe, expect, it } from 'vitest'
import { validateCharacterData, validateGameData, validateGameListData } from './game-data-validation.js'

const VALID_GAME = {
  id: 'test-game',
  name: 'Test Game',
  shortName: 'Test',
  description: 'A valid test game.',
  characters: ['test-character'],
  inputSchemes: [{
    id: 'default',
    name: 'Default',
    actions: ['P'],
    bindableActions: ['P'],
    defaultBindings: { default: { BtnX: 'P' } },
    directionNotation: {
      neutral: 'n',
      directions: [
        { id: 'n', label: 'Neutral', symbol: '○', mirror: 'n' },
        { id: 'f', label: 'Forward', symbol: '→', mirror: 'b' },
        { id: 'b', label: 'Back', symbol: '←', mirror: 'f' },
      ],
    },
  }],
}

describe('game data validation', () => {
  it('accepts structurally valid game and character data', () => {
    expect(validateGameData(VALID_GAME, 'test-game.yaml')).toBe(VALID_GAME)
    expect(validateCharacterData({ id: 'test-character', name: 'Test Character' }, 'character.yaml')).toEqual({ id: 'test-character', name: 'Test Character' })
  })

  it('rejects a neutral direction that is not declared', () => {
    const game = structuredClone(VALID_GAME)
    game.inputSchemes[0]!.directionNotation.neutral = 'x'

    expect(() => validateGameData(game, 'test-game.yaml')).toThrow('game.inputSchemes[0].directionNotation.neutral must reference a direction ID')
  })

  it('rejects mirrors that do not reference a declared direction', () => {
    const game = structuredClone(VALID_GAME)
    game.inputSchemes[0]!.directionNotation.directions[1]!.mirror = 'x'

    expect(() => validateGameData(game, 'test-game.yaml')).toThrow('game.inputSchemes[0].directionNotation.directions[1].mirror must reference a direction ID')
  })

  it('rejects incomplete bindable action records', () => {
    expect(() => validateGameData({
      ...VALID_GAME,
      inputSchemes: [{ ...VALID_GAME.inputSchemes[0], bindableActions: [{ id: 'P' }] }],
    }, 'test-game.yaml')).toThrow('game.inputSchemes[0].bindableActions[0].label must be a non-empty string')
  })

  it('requires default bindings for every input scheme', () => {
    const game = structuredClone(VALID_GAME)
    Reflect.deleteProperty(game.inputSchemes[0]!, 'defaultBindings')

    expect(() => validateGameData(game, 'test-game.yaml')).toThrow('game.inputSchemes[0].defaultBindings must be an object')
  })

  it('allows fixed Eddienput symbols in default bindings', () => {
    const game = {
      ...VALID_GAME,
      inputSchemes: [{ ...VALID_GAME.inputSchemes[0], defaultBindings: { default: { BtnStart: 'START' } } }],
    }

    expect(() => validateGameData(game, 'test-game.yaml')).not.toThrow()
  })

  it('validates optional scheme action rows and game lists', () => {
    const game = {
      ...VALID_GAME,
      inputSchemes: [{ ...VALID_GAME.inputSchemes[0], specialActions: ['FN'], actionRows: [['P']] }],
    }

    expect(validateGameListData([game], 'games.json')).toEqual([game])
    expect(() => validateGameData({ ...game, inputSchemes: [{ ...game.inputSchemes[0], actionRows: [['P', 1]] }] }, 'test-game.yaml')).toThrow('game.inputSchemes[0].actionRows[0] must be an array of strings')
    expect(() => validateGameListData({}, 'games.json')).toThrow('games must be an array')
  })

  it('validates layout-specific default bindings', () => {
    const game = {
      ...VALID_GAME,
      inputSchemes: [{ ...VALID_GAME.inputSchemes[0], defaultBindings: { default: { BtnX: 'P' }, gamepad: { BtnA: 'P' } } }],
    }

    expect(validateGameData(game, 'test-game.yaml')).toBe(game)
    const invalidGame = {
      ...game,
      inputSchemes: [{
        ...game.inputSchemes[0],
        defaultBindings: { default: { BtnX: 1 } },
      }],
    }
    expect(() => validateGameData(invalidGame, 'test-game.yaml')).toThrow('game.inputSchemes[0].defaultBindings.default.BtnX must be a non-empty string')
  })

})
