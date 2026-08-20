import { parse } from 'yaml'
import { describe, expect, it } from 'vitest'
import { parseEddieinput } from '../../lib/eddieinput'
import { parsePlaybackConfig } from '../../lib/playback-config'
import { getConfigMacros } from './game-config-macros'
import { getAvailableEddieinputActions } from './input-actions'
import { getBindingActions } from './game-bindings'
import type { Game, InputScheme } from './types'

const FIXTURE_SOURCE = getRawFile(import.meta.glob('../../../tests/fixtures/playbacks/marvel-tokon-comprehensive.txt', { eager: true, import: 'default', query: '?raw' }) as Record<string, string>, '../../../tests/fixtures/playbacks/marvel-tokon-comprehensive.txt')
const MARVEL_TOKON_GAME = parse(getRawFile(import.meta.glob('../../../data/games/marvel-tokon/game.yaml', { eager: true, import: 'default', query: '?raw' }) as Record<string, string>, '../../../data/games/marvel-tokon/game.yaml')) as Game
const STANDARD_SCHEME = getStandardScheme(MARVEL_TOKON_GAME)
const STANDARD_CONFIG = MARVEL_TOKON_GAME.configs?.[STANDARD_SCHEME.id]

function getRawFile(files: Record<string, string>, path: string) {
  const source = files[path]
  if (!source) throw new Error(`Missing fixture: ${path}`)
  return source
}

function getStandardScheme(game: Game): InputScheme {
  const scheme = game.inputSchemes?.find((item) => item.id === 'standard')
  if (!scheme) throw new Error('MARVEL Tōkon Standard input scheme is missing.')
  return scheme
}

function getSequenceSources(source: ReturnType<typeof parsePlaybackConfig>) {
  return source.sections.flatMap((section) => section.blocks.flatMap((block) => (
    block.kind === 'sequence' ? [block.sequence.source] : block.options.map((option) => option.sequence.source)
  )))
}

describe('MARVEL Tōkon comprehensive playback', () => {
  it('parses every supported playback structure and configured input', () => {
    const playback = parsePlaybackConfig(FIXTURE_SOURCE)
    const macros = getConfigMacros(STANDARD_CONFIG)
    const inputTokens = new Set(FIXTURE_SOURCE.split(/\s+/).flatMap((token) => [token, ...token.split('+')]))

    expect(playback.configPath).toBe('configs\\dojo-marvel-tokon-standard.json')
    expect(playback.sections).toMatchObject([
      { loops: 1, description: '', blocks: [{ kind: 'sequence', sequence: { description: 'Root sequence\nDirections, actions, aliases, and special actions' } }] },
      {
        loops: 2,
        description: 'Loop with nested mixups',
        blocks: [
          { kind: 'sequence', sequence: { description: 'Before mixups' } },
          { kind: 'mixup', description: 'Team mixup', options: [
            { weight: 3, sequence: { description: 'Core and dedicated controls' } },
            { weight: 2, sequence: { description: 'Universal actions' } },
            { weight: 1, sequence: { description: 'Hold and release macros' } },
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

    for (const action of STANDARD_SCHEME.actions) {
      expect(inputTokens).toContain(getBindingActions(STANDARD_SCHEME).find((binding) => binding.key === action)?.label)
    }
    expect(inputTokens).not.toContain('LM')
    expect(inputTokens).not.toContain('HM')
    expect(inputTokens).not.toContain('LA')
    expect(inputTokens).toContain('L+M')
    expect(inputTokens).toContain('M+H')
    expect(inputTokens).toContain('L+A')
    for (const macro of Object.keys(macros)) {
      expect(inputTokens).toContain(macro)
    }
    for (const sequence of getSequenceSources(playback)) {
      expect(() => parseEddieinput(sequence, getAvailableEddieinputActions(STANDARD_SCHEME), macros, STANDARD_SCHEME.directionNotation)).not.toThrow()
    }
  })
})
