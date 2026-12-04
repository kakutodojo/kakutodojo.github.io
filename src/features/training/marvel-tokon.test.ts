import { parse } from 'yaml'
import { describe, expect, it } from 'vitest'
import { parseEddieinput } from '../../lib/eddieinput'
import { getDefaultEddienputConfig } from '../../lib/eddieinput-config-generation.js'
import { validateGameData } from '../../lib/game-data-validation.js'
import { getActionNotationLabels, getBindingActions, getDefaultBindings, getRemappedConfig } from './game-bindings'
import { getConfigMacros, getConfiguredGameConfig } from './game-config-macros'
import { getAvailableEddieinputActions } from './input-actions'
import type { Game, InputScheme } from './types'

const MARVEL_TOKON_GAME = parse(getRawFile(import.meta.glob('../../../data/games/marvel-tokon/game.yaml', { eager: true, import: 'default', query: '?raw' }) as Record<string, string>, '../../../data/games/marvel-tokon/game.yaml')) as Game
const CHARACTER_FILE_PREFIX = '../../../data/games/marvel-tokon/characters/'
const CHARACTER_FILES = import.meta.glob('../../../data/games/marvel-tokon/characters/*.yaml', { eager: true, import: 'default', query: '?raw' }) as Record<string, string>
const STANDARD_SCHEME = getStandardScheme(MARVEL_TOKON_GAME)
const STANDARD_CONFIG = MARVEL_TOKON_GAME.configs?.[STANDARD_SCHEME.id]
const EXPECTED_CHARACTER_IDS = [
  'captain-america',
  'iron-man',
  'hulk',
  'black-panther',
  'spider-man',
  'ms-marvel',
  'star-lord',
  'peni-parker',
  'storm',
  'magik',
  'wolverine',
  'danger',
  'doctor-doom',
  'magneto',
  'green-goblin',
  'carnage',
  'ghost-rider',
  'blade',
  'deadpool',
  'loki',
]
const EXPECTED_DEFAULT_BINDINGS = {
  leverless: {
    BtnX: 'L', BtnY: 'M', BtnShoulderR: 'H', BtnShoulderL: 'QD',
    BtnA: 'A', BtnB: 'U', TriggerR: 'QS', TriggerL: 'QA',
  },
  wasd: {
    BtnX: 'L', BtnY: 'M', BtnShoulderR: 'H', BtnShoulderL: 'QD',
    BtnA: 'A', BtnB: 'U', TriggerR: 'QS', TriggerL: 'QA',
  },
  stick: {
    BtnX: 'L', BtnY: 'M', BtnShoulderR: 'H', BtnShoulderL: 'QD',
    BtnA: 'A', BtnB: 'U', TriggerR: 'QS', TriggerL: 'QA',
  },
  gamepad: {
    BtnX: 'L', BtnY: 'M', BtnB: 'H', BtnA: 'A',
    BtnShoulderL: 'QD', TriggerL: 'QA', BtnShoulderR: 'U', TriggerR: 'QS',
  },
} as const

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

describe('MARVEL Tōkon input data', () => {
  it('passes game-data validation with QA available as a configurable action', () => {
    const bindableActionIds = STANDARD_SCHEME.bindableActions.map((action) => typeof action === 'string' ? action : action.id)

    expect(bindableActionIds).toContain('QA')
    expect(STANDARD_SCHEME.actions).toContain('QA')
    expect(() => validateGameData(MARVEL_TOKON_GAME, 'data/games/marvel-tokon/game.yaml')).not.toThrow()
  })

  it('defines enabled game metadata and the complete ordered launch roster', () => {
    expect(MARVEL_TOKON_GAME).toMatchObject({
      id: 'marvel-tokon',
      order: 3,
      state: 'enabled',
      name: 'MARVEL Tōkon: Fighting Souls',
      shortName: 'MARVEL Tōkon',
      description: 'Build an Eddienput sequence for MARVEL Tōkon: Fighting Souls.',
    })
    expect(MARVEL_TOKON_GAME.characters).toEqual(EXPECTED_CHARACTER_IDS)

    expect(Object.keys(CHARACTER_FILES).sort()).toEqual(
      EXPECTED_CHARACTER_IDS.map((id) => `${CHARACTER_FILE_PREFIX}${id}.yaml`).sort(),
    )
    for (const id of EXPECTED_CHARACTER_IDS) {
      expect(parse(getRawFile(CHARACTER_FILES, `${CHARACTER_FILE_PREFIX}${id}.yaml`))).toMatchObject({ id })
    }
  })

  it('defines its core controls, universal chords, and PlayStation defaults', () => {
    expect(STANDARD_SCHEME.actions).toEqual(['L', 'M', 'H', 'A', 'QD', 'T', 'U', 'QS', 'QA'])
    expect(getBindingActions(STANDARD_SCHEME).map((action) => action.key)).toEqual([
      'L', 'M', 'H', 'A', 'U', 'QS', 'QD', 'T', 'QA', 'LM', 'HM', 'LA', 'RESET',
    ])
    expect(getActionNotationLabels(STANDARD_SCHEME)).toEqual({
      L: 'L', M: 'M', H: 'H', A: 'A', U: 'U', QS: 'QS', QD: 'QD', T: 'T', QA: 'QA', LM: 'L+M', HM: 'M+H', LA: 'L+A', RESET: 'RESET',
    })
    expect(STANDARD_SCHEME.bindableActions.map((action) => typeof action === 'string' ? undefined : action.notation)).toEqual([
      undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, 'L+M', 'M+H', 'L+A', undefined,
    ])
    expect(getBindingActions(STANDARD_SCHEME).map((action) => action.label)).toEqual([
      'L', 'M', 'H', 'A', 'U', 'QS', 'QD', 'T', 'QA', 'L+M', 'M+H', 'L+A', 'Reset',
    ])
    expect(getBindingActions(STANDARD_SCHEME)).toEqual([
      { key: 'L', label: 'L', selectionLabel: 'L' },
      { key: 'M', label: 'M', selectionLabel: 'M' },
      { key: 'H', label: 'H', selectionLabel: 'H' },
      { key: 'A', label: 'A', selectionLabel: 'A (Assemble)', fallbackMacros: ['Assemble'] },
      { key: 'U', label: 'U', selectionLabel: 'U (Unique)', fallbackMacros: ['Unique'] },
      { key: 'QS', label: 'QS', selectionLabel: 'QS (Quick Skill)', fallbackMacros: ['QuickSkill', 'Skill'] },
      { key: 'QD', label: 'QD', selectionLabel: 'QD (Quick Dash)', fallbackMacros: ['QuickDash'] },
      { key: 'T', label: 'T', selectionLabel: 'T (Tag)', fallbackMacros: ['Tag'] },
      { key: 'QA', label: 'QA', selectionLabel: 'QA (Quick Assemble)' },
      { key: 'LM', label: 'L+M', selectionLabel: 'L+M (Dash)', fallbackMacros: ['Dash'] },
      { key: 'HM', label: 'M+H', selectionLabel: 'M+H (Throw)', fallbackMacros: ['Throw', 'TH'] },
      { key: 'LA', label: 'L+A', selectionLabel: 'L+A' },
      { key: 'RESET', label: 'Reset', selectionLabel: 'Reset position' },
    ])
    const bindingLabels = getBindingActions(STANDARD_SCHEME).map((action) => action.label)
    expect(new Set(bindingLabels).size).toBe(bindingLabels.length)
    expect(bindingLabels.filter((label) => label === 'T')).toHaveLength(1)
    expect(bindingLabels).not.toEqual(expect.arrayContaining(['Dash', 'Throw']))
    expect(Object.keys(STANDARD_SCHEME.defaultBindings)).toEqual(['default', 'gamepad'])
    expect(STANDARD_SCHEME.defaultBindings.default).toEqual({ ...EXPECTED_DEFAULT_BINDINGS.leverless, BtnStart: 'START' })
    for (const [layout, bindings] of Object.entries(EXPECTED_DEFAULT_BINDINGS)) {
      expect(getDefaultBindings(getBindingActions(STANDARD_SCHEME), STANDARD_SCHEME, layout as keyof typeof EXPECTED_DEFAULT_BINDINGS)).toEqual(bindings)
      expect(Object.values(bindings).sort()).toEqual(['A', 'H', 'L', 'M', 'QA', 'QD', 'QS', 'U'])
    }
    expect(getDefaultEddienputConfig(STANDARD_CONFIG!, STANDARD_SCHEME).Symbols).toMatchObject({
      L: 'BtnX', M: 'BtnY', H: 'BtnShoulderR', A: 'BtnA', U: 'BtnB', QD: 'BtnShoulderL', QS: 'TriggerR', QA: 'TriggerL',
    })
    expect(getDefaultEddienputConfig(STANDARD_CONFIG!, STANDARD_SCHEME).Symbols).not.toHaveProperty('l')
  })

  it('keeps QA primitive by default and expands it to L+A only when selected', () => {
    const defaultConfig = getConfiguredGameConfig(STANDARD_CONFIG!, STANDARD_SCHEME, {})
    const macroConfig = getConfiguredGameConfig(STANDARD_CONFIG!, STANDARD_SCHEME, { QA: 'l-plus-a' })

    expect(getConfigMacros(defaultConfig)).not.toHaveProperty('QA')
    expect(parseEddieinput('QA [QA] W1 ]QA[', getAvailableEddieinputActions(STANDARD_SCHEME), getConfigMacros(defaultConfig), STANDARD_SCHEME.directionNotation)).toEqual([
      { direction: '5', actions: ['QA'] },
      { direction: '5', actions: ['QA'] },
      { direction: '5', actions: ['QA'] },
      { direction: '5', actions: [] },
    ])
    expect(getConfigMacros(macroConfig)).toMatchObject({ QA: 'L+A', '[QA]': '[L]+[A]', ']QA[': ']L[+]A[' })
    expect(parseEddieinput('QA [QA] W1 ]QA[', getAvailableEddieinputActions(STANDARD_SCHEME), getConfigMacros(macroConfig), STANDARD_SCHEME.directionNotation)).toEqual([
      { direction: '5', actions: ['L', 'A'] },
      { direction: '5', actions: ['L', 'A'] },
      { direction: '5', actions: ['L', 'A'] },
      { direction: '5', actions: [] },
    ])

    const remapped = getRemappedConfig(macroConfig, STANDARD_SCHEME, getBindingActions(STANDARD_SCHEME), { BtnBack: 'QA' }, {})
    expect(remapped.Symbols).toMatchObject({ 'L+A': 'BtnBack' })
    expect(remapped.Symbols).not.toHaveProperty('QA')
    expect(remapped.Macros).toMatchObject({ QA: 'L+A', '[QA]': '[L]+[A]', ']QA[': ']L[+]A[' })
  })

  it('expands the corrected control aliases and canonical universal chords', () => {
    const macros = getConfigMacros(STANDARD_CONFIG)
    expect(macros).toMatchObject({
      QuickDash: 'QD', '[QuickDash]': '[QD]', ']QuickDash[': ']QD[',
      Dash: 'L+M', '[Dash]': '[L]+[M]', ']Dash[': ']L[+]M[',
      '[L+M]': '[L]+[M]', ']L+M[': ']L[+]M[',
      Throw: 'M+H', TH: 'M+H', '[Throw]': '[M]+[H]', ']Throw[': ']M[+]H[', '[TH]': '[M]+[H]', ']TH[': ']M[+]H[',
      '[L+A]': '[L]+[A]', ']L+A[': ']L[+]A[',
    })

    expect(parseEddieinput(
      'Assemble Tag Unique QuickDash Dash QuickSkill Skill Throw TH L+A',
      getAvailableEddieinputActions(STANDARD_SCHEME),
      macros,
      STANDARD_SCHEME.directionNotation,
    )).toEqual([
      { direction: '5', actions: ['A'] },
      { direction: '5', actions: ['T'] },
      { direction: '5', actions: ['U'] },
      { direction: '5', actions: ['QD'] },
      { direction: '5', actions: ['L', 'M'] },
      { direction: '5', actions: ['QS'] },
      { direction: '5', actions: ['QS'] },
      { direction: '5', actions: ['M', 'H'] },
      { direction: '5', actions: ['M', 'H'] },
      { direction: '5', actions: ['L', 'A'] },
    ])

    expect(parseEddieinput(
      '[Dash] W1 ]Dash[ [QuickDash] W1 ]QuickDash[ [L+A] W1 ]L+A[',
      getAvailableEddieinputActions(STANDARD_SCHEME),
      macros,
      STANDARD_SCHEME.directionNotation,
    )).toEqual([
      { direction: '5', actions: ['L', 'M'] },
      { direction: '5', actions: ['L', 'M'] },
      { direction: '5', actions: [] },
      { direction: '5', actions: ['QD'] },
      { direction: '5', actions: ['QD'] },
      { direction: '5', actions: [] },
      { direction: '5', actions: ['L', 'A'] },
      { direction: '5', actions: ['L', 'A'] },
      { direction: '5', actions: [] },
    ])
  })

  it.each([
    'AirDash', '[AirDash]', ']AirDash[',
    'AD', '[AD]', ']AD[',
    'AC', '[AC]', ']AC[',
    'AssembleCounter', '[AssembleCounter]', ']AssembleCounter[',
    'Crossover', '[Crossover]', ']Crossover[',
  ])('does not resolve removed alias %s', (source) => {
    expect(() => parseEddieinput(
      source,
      getAvailableEddieinputActions(STANDARD_SCHEME),
      getConfigMacros(STANDARD_CONFIG),
      STANDARD_SCHEME.directionNotation,
    )).toThrow()
  })

  it('clears every primitive action', () => {
    expect(parseEddieinput(
      '[L]+[M]+[H]+[A]+[QD]+[T]+[U]+[QS]+[QA] W1 CLEAR',
      getAvailableEddieinputActions(STANDARD_SCHEME),
      getConfigMacros(STANDARD_CONFIG),
      STANDARD_SCHEME.directionNotation,
    )).toEqual([
      { direction: '5', actions: ['L', 'M', 'H', 'A', 'QD', 'T', 'U', 'QS', 'QA'] },
      { direction: '5', actions: ['L', 'M', 'H', 'A', 'QD', 'T', 'U', 'QS', 'QA'] },
      { direction: '5', actions: [] },
    ])
    for (const input of ['l', 'qa', 'clear', 'quickdash']) {
      expect(() => parseEddieinput(
        input,
        getAvailableEddieinputActions(STANDARD_SCHEME),
        getConfigMacros(STANDARD_CONFIG),
        STANDARD_SCHEME.directionNotation,
      )).toThrow(`Unknown input “${input}”.`)
    }
  })
})
