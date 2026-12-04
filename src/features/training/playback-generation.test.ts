import { describe, expect, it } from 'vitest'
import { generatePlayback } from './playback-generation'
import { toGameId, toSchemeId, type Game, type InputScheme } from './types'

const SCHEME: InputScheme = {
  id: toSchemeId('default'),
  name: 'Default',
  actions: ['LP'],
  bindableActions: ['LP'],
  defaultBindings: { default: {} },
  directionNotation: {
    neutral: 'n',
    directions: [
      { id: 'n', label: 'Neutral', symbol: '○', mirror: 'n' },
      { id: 'df', label: 'Down-forward', symbol: '↘', mirror: 'db' },
      { id: 'db', label: 'Down-back', symbol: '↙', mirror: 'df' },
    ],
  },
}

const GAME: Game = {
  id: toGameId('test-game'),
  name: 'Test Game',
  shortName: 'Test',
  description: 'A test game.',
  characters: [],
  inputSchemes: [SCHEME],
}

describe('generatePlayback', () => {
  it('creates a default empty section without provided sections', () => {
    const playback = generatePlayback(GAME, SCHEME, {})

    expect(playback.sections).toEqual([
      { id: 1, description: '', loopCount: 1, blocks: [{ kind: 'sequence', sequence: { id: 1, description: '', source: '', loops: 1 } }] },
    ])
    expect(playback.generatedPlayback).toBe('configs\\dojo-test-game-default.json\n\n')
  })

  it('builds a playback with descriptions from preferences', () => {
    const playback = generatePlayback(GAME, SCHEME, {}, [{
      id: 1,
      description: 'Section',
      loopCount: 1,
      blocks: [{ kind: 'sequence', sequence: { id: 1, description: 'Forward', source: 'df+LP', loops: 1 } }],
    }])

    expect(playback.generatedPlayback).toBe(`configs\\dojo-test-game-default.json

# Forward
df+LP`)
    expect(playback.playbackError).toBeUndefined()
  })

  it('reports the first invalid sequence with its section location', () => {
    const playback = generatePlayback(GAME, SCHEME, {}, [{
      id: 1,
      description: '',
      loopCount: 1,
      blocks: [{ kind: 'sequence', sequence: { id: 1, description: '', source: 'BAD', loops: 1 } }],
    }])

    expect(playback.playbackError).toBe('Section 1, sequence 1: Unknown input “BAD”.')
  })

  it('warns about actions that the current bindings cannot perform', () => {
    const scheme: InputScheme = { ...SCHEME, specialActions: ['RESET'], resetAction: 'RESET' }
    const sections = [{
      id: 1,
      description: '',
      loopCount: 1,
      blocks: [{ kind: 'sequence' as const, sequence: { id: 1, description: '', source: 'LP RESET', loops: 1 } }],
    }]

    expect(generatePlayback(GAME, scheme, {}, sections).playbackWarning).toBeUndefined()
    const unbound = generatePlayback(GAME, scheme, {}, sections, ['RESET'])
    expect(unbound.playbackError).toBeUndefined()
    expect(unbound.playbackWarning).toBe('Section 1, sequence 1: RESET is not bound in the current settings, so the downloaded config cannot perform it.')
  })

  it('reports invalid mixup options with their location', () => {
    const playback = generatePlayback(GAME, SCHEME, {}, [{
      id: 1,
      description: '',
      loopCount: 1,
      blocks: [{
        kind: 'mixup',
        id: 1,
        description: '',
        options: [{ id: 1, weight: 1, sequence: { id: 1, description: '', source: 'BAD', loops: 1 } }],
      }],
    }])

    expect(playback.playbackError).toBe('Section 1, mixup 1, option 1: Unknown input “BAD”.')
  })
})
