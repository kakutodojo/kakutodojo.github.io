import { describe, expect, it } from 'vitest'
import { sequenceInputReaderMetadata } from '@/engine/implementations/2d/sequence/composition'
import type { DirectionNotation } from './eddieinput'
import { moveInputToCommand, type MoveInputCommandOptions } from './move-input-to-command'
import { createCommandNotation } from './notation-format'
import { mirrorNotationProfile, NOTATION_PROFILES, type NotationButtons, type NotationProfileId } from './notation-profiles'

const CLASSIC: NotationButtons = {
  actions: ['LP', 'MP', 'HP', 'LK', 'MK', 'HK'],
  buttonAliases: { P: ['LP', 'MP', 'HP'], K: ['LK', 'MK', 'HK'] },
}
const MIRRORED_PAIRS = [['1', '3'], ['4', '6'], ['7', '9']] as const
const DIRECTION_NOTATION: DirectionNotation = {
  neutral: '5',
  directions: MIRRORED_PAIRS.flatMap(([left, right]) => [{ id: left, label: left, symbol: left, mirror: right }, { id: right, label: right, symbol: right, mirror: left }]),
}

function format(input: string, profile: NotationProfileId, buttons = CLASSIC) {
  return createCommandNotation(NOTATION_PROFILES[profile], buttons).formatInput(input)
}

function describeCommand(input: string, options: MoveInputCommandOptions = {}, buttons = CLASSIC) {
  const command = moveInputToCommand(input, { ...options, ...(buttons.buttonAliases ? { buttonAliases: buttons.buttonAliases } : {}) })
  return sequenceInputReaderMetadata.describeCommand!(command)!
}

describe('createCommandNotation', () => {
  it('formats canonical commands in every profile', () => {
    expect(format('236P', 'numpad')).toBe('236P')
    expect(format('236P', 'arrows')).toBe('↓↘→ + P')
    expect(format('236P', 'letters')).toBe('d, df, f + P')
    expect(format('[4]6P', 'arrows')).toBe('[←]→ + P')
    expect(format('[4]6P', 'letters')).toBe('[b], f + P')
    expect(format('LP > 236]LP[ > LP+LK', 'arrows')).toBe('LP > ↓↘→ + ]LP[ > LP+LK')
    expect(format('66', 'letters')).toBe('f, f')
  })

  it('shows every alternative of an input', () => {
    const { formatInput } = createCommandNotation(NOTATION_PROFILES.numpad, CLASSIC)
    expect(formatInput('623P', ['323', '636'])).toBe('623P / 323P / 636P')
    expect(formatInput('LP > 623P > K', ['323'])).toBe('LP > 623P / 323P > K')
  })

  it('formats described commands', () => {
    const { formatStages, formatCommand } = createCommandNotation(NOTATION_PROFILES.numpad, CLASSIC)
    const cases: [string, MoveInputCommandOptions, string[]][] = [
      ['236P > 6K', {}, ['236P', '6K']],
      ['236PP', {}, ['236PP']],
      ['P+K', {}, ['P+K']],
      ['LP+K', {}, ['K+LP']],
      ['[4]6P', {}, ['[4]6P']],
      ['236[P]', {}, ['236[P]']],
      ['623P', { alternatives: ['323'] }, ['623P / 323P']],
      ['6248P', { rotation: true }, ['6248P']],
      ['62486248P', { rotation: { rotations: 2 } }, ['62486248P']],
      ['66', {}, ['6', '6']],
    ]
    for (const [input, options, stages] of cases) expect(formatStages(describeCommand(input, options)), input).toEqual(stages)
    expect(formatCommand(describeCommand('236P > 6K'))).toBe('236P > 6K')
    expect(formatCommand(describeCommand('623P', { alternatives: ['323'] }))).toBe('623P')
    expect(formatCommand({ stages: [{ buttons: [{ groups: [['LP'], ['HP']], trigger: 'press' }] }] })).toBe('LP/HP')
  })

  it('keeps two double taps apart', () => {
    const { formatCommand } = createCommandNotation(NOTATION_PROFILES.numpad, CLASSIC)
    expect(formatCommand(describeCommand('66 > 66'))).toBe('66 > 66')
    expect(formatCommand(describeCommand('66 > 44'))).toBe('66 > 44')
  })

  it('mirrors only the notation that shows the screen', () => {
    const formatMirrored = (profile: NotationProfileId) => createCommandNotation(mirrorNotationProfile(NOTATION_PROFILES[profile], DIRECTION_NOTATION), CLASSIC).formatInput('[4]236P')
    expect(formatMirrored('arrows')).toBe('[→]↓↙← + P')
    expect(formatMirrored('numpad')).toBe('[4]236P')
    expect(formatMirrored('letters')).toBe('[b], d, df, f + P')
  })

  it('formats direction steps and buttons on their own', () => {
    const { formatPart } = createCommandNotation(NOTATION_PROFILES.arrows, CLASSIC)
    expect(formatPart('down-forward')).toBe('↘')
    expect(formatPart('LP', 'P')).toBe('LP+P')
  })
})
