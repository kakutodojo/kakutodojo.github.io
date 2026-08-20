import { describe, expect, it } from 'vitest'
import { groupInputHistory, mirrorDirection, parseEddieinput, type DirectionNotation } from './eddieinput'

const NUMPAD_NOTATION: DirectionNotation = {
  neutral: '5',
  directions: [
    { id: '7', label: 'Up-back', symbol: '↖', mirror: '9' },
    { id: '8', label: 'Up', symbol: '↑', mirror: '8' },
    { id: '9', label: 'Up-forward', symbol: '↗', mirror: '7' },
    { id: '4', label: 'Back', symbol: '←', mirror: '6' },
    { id: '5', label: 'Neutral', symbol: '○', mirror: '5' },
    { id: '6', label: 'Forward', symbol: '→', mirror: '4' },
    { id: '1', label: 'Down-back', symbol: '↙', mirror: '3' },
    { id: '2', label: 'Down', symbol: '↓', mirror: '2' },
    { id: '3', label: 'Down-forward', symbol: '↘', mirror: '1' },
  ],
}

const DFBU_NOTATION: DirectionNotation = {
  neutral: 'n',
  directions: [
    { id: 'ub', label: 'Up-back', symbol: '↖', mirror: 'uf' },
    { id: 'u', label: 'Up', symbol: '↑', mirror: 'u' },
    { id: 'uf', label: 'Up-forward', symbol: '↗', mirror: 'ub' },
    { id: 'b', label: 'Back', symbol: '←', mirror: 'f' },
    { id: 'n', label: 'Neutral', symbol: '○', mirror: 'n' },
    { id: 'f', label: 'Forward', symbol: '→', mirror: 'b' },
    { id: 'db', label: 'Down-back', symbol: '↙', mirror: 'df' },
    { id: 'd', label: 'Down', symbol: '↓', mirror: 'd' },
    { id: 'df', label: 'Down-forward', symbol: '↘', mirror: 'db' },
  ],
}

describe('parseEddieinput macros', () => {
  it('expands simultaneous action macros into input history actions', () => {
    expect(parseEddieinput('2+PP', ['LP', 'MP', 'HP'], { PP: 'LP+MP' }, NUMPAD_NOTATION)).toEqual([
      { direction: '2', actions: ['LP', 'MP'] },
    ])
  })

  it('expands standalone macros into multiple frames', () => {
    expect(parseEddieinput('QCF', ['LP'], { QCF: '2 3 6' }, NUMPAD_NOTATION)).toEqual([
      { direction: '2', actions: [] },
      { direction: '3', actions: [] },
      { direction: '6', actions: [] },
    ])
  })

  it('rejects holds and releases of macros', () => {
    expect(() => parseEddieinput('[PP]', ['LP', 'MP'], { PP: 'LP+MP' }, NUMPAD_NOTATION)).toThrow('cannot be held or released')
  })

  it('expands explicitly configured hold macros', () => {
    expect(parseEddieinput('[DI] W1 ]DI[', ['HP', 'HK'], {
      '[DI]': '[HP]+[HK]',
      ']DI[': ']HP[+]HK[',
    }, NUMPAD_NOTATION)).toEqual([
      { direction: '5', actions: ['HP', 'HK'] },
      { direction: '5', actions: ['HP', 'HK'] },
      { direction: '5', actions: [] },
    ])
  })

  it('uses explicit hold macros with simultaneous inputs', () => {
    expect(parseEddieinput('2+[DI]', ['HP', 'HK'], {
      DI: 'HP+HK',
      '[DI]': '[HP]+[HK]',
    }, NUMPAD_NOTATION)).toEqual([
      { direction: '2', actions: ['HP', 'HK'] },
    ])
  })

  it('lets a same-frame release override a macro-expanded press', () => {
    expect(parseEddieinput('DI+]HK[', ['HP', 'HK'], { DI: 'HP+HK' }, NUMPAD_NOTATION)).toEqual([
      { direction: '5', actions: ['HP'] },
    ])
  })

  it('uses the final same-frame action state after macro expansion', () => {
    expect(parseEddieinput(']HK[+DI', ['HP', 'HK'], { DI: 'HP+HK' }, NUMPAD_NOTATION)).toEqual([
      { direction: '5', actions: ['HP', 'HK'] },
    ])
  })

  it('uses the game-provided directional notation and neutral input', () => {
    expect(parseEddieinput('d df LP W1', ['LP'], {}, DFBU_NOTATION)).toEqual([
      { direction: 'd', actions: [] },
      { direction: 'df', actions: [] },
      { direction: 'n', actions: ['LP'] },
      { direction: 'n', actions: [] },
    ])
    expect(() => parseEddieinput('D', [], {}, DFBU_NOTATION)).toThrow('Unknown input “D”.')
    expect(() => parseEddieinput('DF', [], {}, DFBU_NOTATION)).toThrow('Unknown input “DF”.')
  })

  it('preserves canonical action IDs and exact notation case', () => {
    expect(parseEddieinput('l Flow [qa] W1 ]qa[', ['l', 'Flow', 'qa'], {}, NUMPAD_NOTATION)).toEqual([
      { direction: '5', actions: ['l'] },
      { direction: '5', actions: ['Flow'] },
      { direction: '5', actions: ['qa'] },
      { direction: '5', actions: ['qa'] },
      { direction: '5', actions: [] },
    ])
    for (const input of ['L', 'flow', 'FLOW', 'QA']) {
      expect(() => parseEddieinput(input, ['l', 'Flow', 'qa'], {}, NUMPAD_NOTATION)).toThrow(`Unknown input “${input}”.`)
    }
  })

  it('maps explicit notation back to canonical internal action IDs', () => {
    expect(parseEddieinput('L [QA] W1 ]QA[', [
      { id: 'light', notation: 'L' },
      { id: 'quick-assemble', notation: 'QA' },
    ], {}, NUMPAD_NOTATION)).toEqual([
      { direction: '5', actions: ['light'] },
      { direction: '5', actions: ['quick-assemble'] },
      { direction: '5', actions: ['quick-assemble'] },
      { direction: '5', actions: [] },
    ])
  })

  it('rejects duplicate exact action notations before parsing', () => {
    expect(() => parseEddieinput('LP', ['LP', { id: 'light-punch', notation: 'LP' }], {}, NUMPAD_NOTATION)).toThrow(
      'Duplicate Eddienput action notation “LP” for actions “LP” and “light-punch”.',
    )
  })

  it('allows case-distinct action and direction notation', () => {
    expect(parseEddieinput('LP lp', ['LP', 'lp'], {}, NUMPAD_NOTATION)).toEqual([
      { direction: '5', actions: ['LP'] },
      { direction: '5', actions: ['lp'] },
    ])
    const notation = { ...DFBU_NOTATION, directions: [...DFBU_NOTATION.directions, { id: 'D', label: 'Alternate down', symbol: 'D', mirror: 'D' }] }
    expect(parseEddieinput('d D', [], {}, notation)).toEqual([
      { direction: 'd', actions: [] },
      { direction: 'D', actions: [] },
    ])
  })

  it('rejects duplicate exact direction notation before lookup', () => {
    const notation = { ...DFBU_NOTATION, directions: [...DFBU_NOTATION.directions, { id: 'd', label: 'Duplicate down', symbol: '↓', mirror: 'd' }] }
    expect(() => parseEddieinput('d', [], {}, notation)).toThrow('Duplicate Eddienput direction notation “d”.')
  })

  it('matches macro names and expanded tokens exactly', () => {
    expect(parseEddieinput('Alias alias', ['Flow', 'flow'], { Alias: 'Flow', alias: 'flow' }, NUMPAD_NOTATION)).toEqual([
      { direction: '5', actions: ['Flow'] },
      { direction: '5', actions: ['flow'] },
    ])
    expect(() => parseEddieinput('ALIAS', ['Flow'], { Alias: 'Flow' }, NUMPAD_NOTATION)).toThrow('Unknown input “ALIAS”.')
  })

  it('uses the last simultaneous directional input and mirrors game-defined directions', () => {
    expect(parseEddieinput('df+db', [], {}, DFBU_NOTATION)).toEqual([{ direction: 'db', actions: [] }])
    expect(parseEddieinput('3+]4[', [], {}, NUMPAD_NOTATION)).toEqual([{ direction: '5', actions: [] }])
    expect(parseEddieinput('[4] 3+]4[', [], {}, NUMPAD_NOTATION)).toEqual([
      { direction: '4', actions: [] },
      { direction: '5', actions: [] },
    ])
    expect(() => parseEddieinput('invalid', [], {}, DFBU_NOTATION)).toThrow('Unknown input “invalid”.')
    expect(mirrorDirection('df', DFBU_NOTATION)).toBe('db')
    expect(groupInputHistory([{ direction: 'n', actions: [] }, { direction: 'n', actions: [] }])).toEqual([{ direction: 'n', actions: [], frames: 2 }])
  })
})
