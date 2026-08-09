import { parse } from 'yaml'
import { describe, expect, it } from 'vitest'
import { parseEddieinput } from '../../lib/eddieinput'
import { parsePlaybackConfig } from '../../lib/playback-config'
import { getConfigMacros } from './game-config-macros'
import { getAvailableInputActions } from './input-actions'
import type { Game, InputScheme } from './types'

const FIXTURE_SOURCE = getRawFile(import.meta.glob('../../../tests/fixtures/playbacks/sf6-classic-comprehensive.txt', { eager: true, import: 'default', query: '?raw' }) as Record<string, string>, '../../../tests/fixtures/playbacks/sf6-classic-comprehensive.txt')
const SF6_GAME = parse(getRawFile(import.meta.glob('../../../data/games/sf6/game.yaml', { eager: true, import: 'default', query: '?raw' }) as Record<string, string>, '../../../data/games/sf6/game.yaml')) as Game
const CLASSIC_SCHEME = getClassicScheme(SF6_GAME)
const CLASSIC_CONFIG = SF6_GAME.configs?.[CLASSIC_SCHEME.id]

function getClassicScheme(game: Game): InputScheme {
  const scheme = game.inputSchemes?.find((item) => item.id === 'classic')
  if (!scheme) throw new Error('SF6 Classic input scheme is missing.')
  return scheme
}

function getRawFile(files: Record<string, string>, path: string) {
  const source = files[path]
  if (!source) throw new Error(`Missing fixture: ${path}`)
  return source
}

function getSequenceSources(source: ReturnType<typeof parsePlaybackConfig>) {
  return source.sections.flatMap((section) => section.blocks.flatMap((block) => (
    block.kind === 'sequence' ? [block.sequence.source] : block.options.map((option) => option.sequence.source)
  )))
}

describe('SF6 Classic comprehensive playback', () => {
  it('parses every supported playback structure and input from the Classic config', () => {
    const playback = parsePlaybackConfig(FIXTURE_SOURCE)
    const macros = getConfigMacros(CLASSIC_CONFIG)
    const inputTokens = new Set(FIXTURE_SOURCE.split(/\s+/).flatMap((token) => token.split('+')))

    expect(playback.configPath).toBe('configs\\dojo-sf6-classic.json')
    expect(playback.sections).toMatchObject([
      {
        loops: 1,
        description: '',
        blocks: [{ kind: 'sequence', sequence: { description: 'Root sequence\nDirections, actions, and special actions' } }],
      },
      {
        loops: 2,
        description: 'Loop with nested mixups',
        blocks: [
          { kind: 'sequence', sequence: { description: 'Before mixups' } },
          { kind: 'mixup', description: 'Strike mixup', options: [
            { weight: 3, sequence: { description: 'Punch macros\nKick macros', source: 'PP PPP\nLMP LHP MHP' } },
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

    for (const action of getAvailableInputActions(CLASSIC_SCHEME)) {
      expect(inputTokens).toContain(action)
    }
    for (const macro of Object.keys(macros)) {
      expect(inputTokens).toContain(macro)
    }
    for (const sequence of getSequenceSources(playback)) {
      expect(() => parseEddieinput(sequence, getAvailableInputActions(CLASSIC_SCHEME), macros, CLASSIC_SCHEME.directionNotation)).not.toThrow()
    }
  })
})
