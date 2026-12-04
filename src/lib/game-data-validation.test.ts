import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'
import { validateCharacterData, validateGameData, validateGameListData } from './game-data-validation.js'

const EXISTING_GAME_FILES = import.meta.glob('../../data/games/*/game.yaml', { eager: true, import: 'default', query: '?raw' }) as Record<string, string>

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

  it('allows case-distinct direction IDs and rejects exact duplicates', () => {
    const game = structuredClone(VALID_GAME)
    game.inputSchemes[0]!.directionNotation.directions.push({ id: 'F', label: 'Displayed Forward', symbol: '⇢', mirror: 'b' })
    expect(() => validateGameData(game, 'test-game.yaml')).not.toThrow()

    game.inputSchemes[0]!.directionNotation.directions.push({ id: 'f', label: 'Duplicate Forward', symbol: '→', mirror: 'b' })

    expect(() => validateGameData(game, 'test-game.yaml')).toThrow(
      'directionNotation.directions[4].id must be unique within this input scheme (f)',
    )
  })

  it('rejects incomplete bindable action records', () => {
    expect(() => validateGameData({
      ...VALID_GAME,
      inputSchemes: [{ ...VALID_GAME.inputSchemes[0], bindableActions: [{ id: 'P' }] }],
    }, 'test-game.yaml')).toThrow('game.inputSchemes[0].bindableActions[0].label must be a non-empty string')
  })

  it('requires unique effective binding labels while allowing disambiguated descriptive labels', () => {
    const disambiguated = {
      ...VALID_GAME,
      inputSchemes: [{
        ...VALID_GAME.inputSchemes[0],
        bindableActions: [
          { id: 'TAG', label: 'Team action', bindingLabel: 'Tag' },
          { id: 'THROW', label: 'Team action', bindingLabel: 'Throw' },
        ],
      }],
    }
    const duplicate = {
      ...VALID_GAME,
      inputSchemes: [{
        ...VALID_GAME.inputSchemes[0],
        bindableActions: ['T', { id: 'THROW', label: 'M+H (Throw)', bindingLabel: 'T' }],
      }],
    }

    expect(() => validateGameData(disambiguated, 'test-game.yaml')).not.toThrow()
    expect(() => validateGameData(duplicate, 'test-game.yaml')).toThrow('game.inputSchemes[0].bindableActions[1] must have a unique effective binding label (T)')
  })

  it('rejects duplicate bindable action IDs', () => {
    const scheme = {
      ...VALID_GAME.inputSchemes[0],
      bindableActions: ['P', { id: 'P', label: 'Punch', bindingLabel: 'Punch' }],
    }

    expect(() => validateGameData({ ...VALID_GAME, inputSchemes: [scheme] }, 'test-game.yaml')).toThrow('game.inputSchemes[0].bindableActions[1] must have a unique action ID under action-style normalization within this input scheme (P collides with P)')
  })

  it('rejects case-only action ID collisions within an input scheme', () => {
    const scheme = {
      ...VALID_GAME.inputSchemes[0],
      bindableActions: [
        { id: 'QA', label: 'Quick Assemble' },
        { id: 'qa', label: 'Quick Assist' },
      ],
    }

    expect(() => validateGameData({ ...VALID_GAME, inputSchemes: [scheme] }, 'test-game.yaml')).toThrow(
      'game.inputSchemes[0].bindableActions[1] must have a unique action ID under action-style normalization within this input scheme (qa collides with QA)',
    )
  })

  it('does not normalize presentation labels when checking IDs', () => {
    const scheme = {
      ...VALID_GAME.inputSchemes[0],
      actions: ['P', 'K'],
      bindableActions: [
        { id: 'P', label: 'Attack', bindingLabel: 'Punch' },
        { id: 'K', label: 'attack', bindingLabel: 'Kick' },
      ],
    }

    expect(() => validateGameData({ ...VALID_GAME, inputSchemes: [scheme] }, 'test-game.yaml')).not.toThrow()
  })

  it('validates optional notation with exact, case-sensitive uniqueness', () => {
    const validScheme = {
      ...VALID_GAME.inputSchemes[0],
      actions: ['light'],
      bindableActions: [{ id: 'light', label: 'Light attack', bindingLabel: 'Lt', notation: 'L' }],
    }
    const caseDistinctScheme = {
      ...VALID_GAME.inputSchemes[0],
      bindableActions: ['L', { id: 'light', label: 'Light attack', notation: 'l' }],
    }
    const duplicateScheme = {
      ...VALID_GAME.inputSchemes[0],
      bindableActions: ['L', { id: 'light', label: 'Light attack', notation: 'L' }],
    }

    expect(() => validateGameData({ ...VALID_GAME, inputSchemes: [validScheme] }, 'test-game.yaml')).not.toThrow()
    expect(() => validateGameData({ ...VALID_GAME, inputSchemes: [caseDistinctScheme] }, 'test-game.yaml')).not.toThrow()
    expect(() => validateGameData({ ...VALID_GAME, inputSchemes: [duplicateScheme] }, 'test-game.yaml')).toThrow('must have unique exact effective notation (L)')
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

  it('validates optional special actions and game lists', () => {
    const game = {
      ...VALID_GAME,
      inputSchemes: [{ ...VALID_GAME.inputSchemes[0], specialActions: ['FN'] }],
    }

    expect(validateGameListData([game], 'games.json')).toEqual([game])
    expect(() => validateGameData({ ...game, inputSchemes: [{ ...game.inputSchemes[0], specialActions: ['FN', 1] }] }, 'test-game.yaml')).toThrow('game.inputSchemes[0].specialActions must be an array of strings')
    expect(() => validateGameListData({}, 'games.json')).toThrow('games must be an array')
  })

  it('accepts all existing game YAML', () => {
    for (const [source, contents] of Object.entries(EXISTING_GAME_FILES)) {
      expect(() => validateGameData(parse(contents), source), source).not.toThrow()
    }
  })

  it('validates configurable macro metadata', () => {
    const scheme = { ...VALID_GAME.inputSchemes[0], configurableMacros: [{ id: 'QA', label: 'QA behavior', kind: 'actionOverride', options: [{ id: 'independent', label: 'Independent QA', actions: ['QA'] }] }] }

    expect(() => validateGameData({ ...VALID_GAME, inputSchemes: [scheme] }, 'test-game.yaml')).not.toThrow()
    expect(() => validateGameData({ ...VALID_GAME, inputSchemes: [{ ...scheme, configurableMacros: [{ ...scheme.configurableMacros[0], kind: 'invalid' }] }] }, 'test-game.yaml')).toThrow('game.inputSchemes[0].configurableMacros[0].kind must be macro or actionOverride')
    expect(() => validateGameData({ ...VALID_GAME, inputSchemes: [{ ...scheme, configurableMacros: [{ ...scheme.configurableMacros[0], options: [] }] }] }, 'test-game.yaml')).toThrow('game.inputSchemes[0].configurableMacros[0].options must be a non-empty array')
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

  it('validates the scheme reset action', () => {
    const [scheme] = VALID_GAME.inputSchemes
    const game = (resetAction: unknown) => ({ ...VALID_GAME, inputSchemes: [{ ...scheme, bindableActions: ['P', 'RESET'], resetAction }] })
    expect(validateGameData(game('RESET'), 'test-game.yaml')).toMatchObject({ id: 'test-game' })
    expect(() => validateGameData(game(''), 'test-game.yaml')).toThrow('game.inputSchemes[0].resetAction must be a non-empty string')
    expect(() => validateGameData(game('START'), 'test-game.yaml')).toThrow('game.inputSchemes[0].resetAction must reference a bindable action ID')
  })

  it('validates reset shortcuts', () => {
    const [scheme] = VALID_GAME.inputSchemes
    const game = (resetShortcut: unknown) => ({ ...VALID_GAME, inputSchemes: [{ ...scheme, bindableActions: ['P', 'FN', 'RESET'], resetAction: 'RESET', resetShortcut }] })
    expect(validateGameData(game({ functionModifier: 'FN', defaultButton: 'BtnShoulderR' }), 'test-game.yaml')).toMatchObject({ id: 'test-game' })
    expect(() => validateGameData(game({ functionModifier: 'FN', extra: true }), 'test-game.yaml')).toThrow('game.inputSchemes[0].resetShortcut.extra is not a supported field')
    expect(() => validateGameData(game({}), 'test-game.yaml')).toThrow('game.inputSchemes[0].resetShortcut.functionModifier must be a non-empty string')
    expect(() => validateGameData(game({ functionModifier: 'MISSING' }), 'test-game.yaml')).toThrow('game.inputSchemes[0].resetShortcut.functionModifier must reference a bindable action ID')
    expect(() => validateGameData(game({ functionModifier: 'FN', defaultButton: '' }), 'test-game.yaml')).toThrow('game.inputSchemes[0].resetShortcut.defaultButton must be a non-empty string')
    expect(() => validateGameData({ ...VALID_GAME, inputSchemes: [{ ...scheme, bindableActions: ['P', 'FN'], resetShortcut: { functionModifier: 'FN' } }] }, 'test-game.yaml')).toThrow('game.inputSchemes[0].resetShortcut requires resetAction')
  })
})
