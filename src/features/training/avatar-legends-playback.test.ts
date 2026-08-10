import { parse } from 'yaml'
import { describe, expect, it } from 'vitest'
import { parseEddieinput } from '../../lib/eddieinput'
import { parsePlaybackConfig } from '../../lib/playback-config'
import { getConfigMacros } from './game-config-macros'
import { getAvailableInputActions } from './input-actions'
import type { Game, InputScheme } from './types'

const FIXTURE_SOURCE = getRawFile(import.meta.glob('../../../tests/fixtures/playbacks/avatar-legends-comprehensive.txt', { eager: true, import: 'default', query: '?raw' }) as Record<string, string>, '../../../tests/fixtures/playbacks/avatar-legends-comprehensive.txt')
const AVATAR_LEGENDS_GAME = parse(getRawFile(import.meta.glob('../../../data/games/avatar-legends/game.yaml', { eager: true, import: 'default', query: '?raw' }) as Record<string, string>, '../../../data/games/avatar-legends/game.yaml')) as Game
const STANDARD_SCHEME = getStandardScheme(AVATAR_LEGENDS_GAME)
const STANDARD_CONFIG = AVATAR_LEGENDS_GAME.configs?.[STANDARD_SCHEME.id]

function getRawFile(files: Record<string, string>, path: string) {
  const source = files[path]
  if (!source) throw new Error(`Missing fixture: ${path}`)
  return source
}

function getStandardScheme(game: Game): InputScheme {
  const scheme = game.inputSchemes?.find((item) => item.id === 'standard')
  if (!scheme) throw new Error('Avatar Legends Standard input scheme is missing.')
  return scheme
}

function getSequenceSources(source: ReturnType<typeof parsePlaybackConfig>) {
  return source.sections.flatMap((section) => section.blocks.flatMap((block) => (
    block.kind === 'sequence' ? [block.sequence.source] : block.options.map((option) => option.sequence.source)
  )))
}

describe('Avatar Legends comprehensive playback', () => {
  it('parses every supported playback structure and configured input', () => {
    const playback = parsePlaybackConfig(FIXTURE_SOURCE)
    const macros = getConfigMacros(STANDARD_CONFIG)
    const inputTokens = new Set(FIXTURE_SOURCE.split(/\s+/).flatMap((token) => token.split('+')))

    expect(playback.configPath).toBe('configs\\dojo-avatar-legends-standard.json')
    expect(playback.sections).toMatchObject([
      { loops: 1, description: '', blocks: [{ kind: 'sequence', sequence: { description: 'Root sequence\nDirections, actions, aliases, and special actions' } }] },
      {
        loops: 2,
        description: 'Loop with nested mixups',
        blocks: [
          { kind: 'sequence', sequence: { description: 'Before mixups' } },
          { kind: 'mixup', description: 'Combat mixup', options: [
            { weight: 3, sequence: { description: 'Primary controls\nDash option' } },
            { weight: 2, sequence: { description: 'Hold and release macros' } },
            { weight: 1, sequence: { description: 'Sequence' } },
          ] },
          { kind: 'mixup', description: 'Mixup with a looped option', options: [
            { weight: 2, sequence: { description: 'Repeated option', loops: 3 } },
            { weight: 1, sequence: { description: 'Special actions' } },
          ] },
          { kind: 'sequence', sequence: { description: 'After mixups' } },
        ],
      },
      { loops: 1, description: '', blocks: [{ kind: 'sequence', sequence: { description: 'Final sequence' } }] },
      { loops: 1, description: '', blocks: [{ kind: 'sequence', sequence: { description: 'Empty trailing sequence', source: '' } }] },
    ])

    for (const action of getAvailableInputActions(STANDARD_SCHEME)) {
      expect(inputTokens).toContain(action)
    }
    for (const macro of Object.keys(macros)) {
      expect(inputTokens).toContain(macro)
    }
    for (const sequence of getSequenceSources(playback)) {
      expect(() => parseEddieinput(sequence, getAvailableInputActions(STANDARD_SCHEME), macros, STANDARD_SCHEME.directionNotation)).not.toThrow()
    }
  })
})
