import { parse } from 'yaml'
import { describe, expect, it } from 'vitest'
import { parseEddieinput } from '../../lib/eddieinput'
import { getBindingActions } from './game-bindings'
import { getConfigMacros } from './game-config-macros'
import { getAvailableInputActions } from './input-actions'
import type { Game, InputScheme } from './types'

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

describe('Avatar Legends input data', () => {
  it('defines the primary controls and Flow aliases', () => {
    const macros = getConfigMacros(STANDARD_CONFIG)

    expect(STANDARD_SCHEME.actions).toEqual(['A', 'B', 'C', 'Flow'])
    expect(STANDARD_SCHEME.actionRows).toEqual([['A', 'B', 'C'], ['Flow']])
    expect(getBindingActions(STANDARD_SCHEME)).toEqual([
      { key: 'A', label: 'A', selectionLabel: 'A' },
      { key: 'B', label: 'B', selectionLabel: 'B' },
      { key: 'C', label: 'C', selectionLabel: 'C' },
      { key: 'Flow', label: 'Flow', selectionLabel: 'Flow' },
      { key: 'B+C', label: 'Dash', selectionLabel: 'B+C (Dash)', fallbackMacros: ['Dash'] },
      { key: 'A+B+C', label: 'Super', selectionLabel: 'A+B+C (Super)', fallbackMacros: ['Super', 'S'] },
      { key: 'A+Flow', label: 'Throw', selectionLabel: 'A+Flow (Throw)', fallbackMacros: ['Throw', 'TH'] },
      { key: 'C+Flow', label: 'GR', selectionLabel: 'C+Flow (Guard Reversal)', fallbackMacros: ['GR'] },
    ])
    expect(macros).toMatchObject({ D: 'Flow', F: 'Flow', '[D]': '[Flow]', ']D[': ']Flow[', '[F]': '[Flow]', ']F[': ']Flow[' })
  })

  it('renders D and F as Flow in input history', () => {
    expect(parseEddieinput('D F [D] W1 ]F[', getAvailableInputActions(STANDARD_SCHEME), getConfigMacros(STANDARD_CONFIG), STANDARD_SCHEME.directionNotation)).toEqual([
      { direction: '5', actions: ['FLOW'] },
      { direction: '5', actions: ['FLOW'] },
      { direction: '5', actions: ['FLOW'] },
      { direction: '5', actions: ['FLOW'] },
      { direction: '5', actions: [] },
    ])
  })

  it('expands chord macros and their aliases', () => {
    expect(parseEddieinput('Dash Super S Throw TH GR [Dash] W1 ]Dash[', getAvailableInputActions(STANDARD_SCHEME), getConfigMacros(STANDARD_CONFIG), STANDARD_SCHEME.directionNotation)).toEqual([
      { direction: '5', actions: ['B', 'C'] },
      { direction: '5', actions: ['A', 'B', 'C'] },
      { direction: '5', actions: ['A', 'B', 'C'] },
      { direction: '5', actions: ['A', 'FLOW'] },
      { direction: '5', actions: ['A', 'FLOW'] },
      { direction: '5', actions: ['C', 'FLOW'] },
      { direction: '5', actions: ['B', 'C'] },
      { direction: '5', actions: ['B', 'C'] },
      { direction: '5', actions: [] },
    ])
  })
})
