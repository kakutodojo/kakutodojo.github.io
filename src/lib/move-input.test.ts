import { describe, expect, it } from 'vitest'
import { parseMoveInput, type MoveInputButtons, type MoveInputStep, type MoveInputTrigger } from './move-input'

function press(...ids: string[]): MoveInputButtons[] {
  return [{ ids, trigger: 'press' }]
}

describe('parseMoveInput', () => {
  it('parses chains into directions, buttons, and explicit triggers', () => {
    const trigger: MoveInputTrigger = 'press'
    const firstStage: MoveInputStep | undefined = parseMoveInput('236K')[0]
    expect(firstStage?.buttons[0]?.trigger).toBe(trigger)
    expect(parseMoveInput('236K > 6LK')).toEqual([
      { directions: ['2', '3', '6'], buttons: press('K') },
      { directions: ['6'], buttons: press('LK') },
    ])
    expect(parseMoveInput('LP > LP > 6LK > HP')).toEqual([
      { directions: [], buttons: press('LP') },
      { directions: [], buttons: press('LP') },
      { directions: ['6'], buttons: press('LK') },
      { directions: [], buttons: press('HP') },
    ])
  })

  it('keeps action ids and chords intact', () => {
    expect(parseMoveInput('214LP+LK')).toEqual([
      { directions: ['2', '1', '4'], buttons: press('LP', 'LK') },
    ])
    expect(parseMoveInput('236PP')).toEqual([
      { directions: ['2', '3', '6'], buttons: press('PP') },
    ])
    expect(parseMoveInput('66')).toEqual([
      { directions: ['6', '6'], buttons: [] },
    ])
  })

  it('parses press-and-hold and release triggers', () => {
    expect(parseMoveInput('214[LP]')).toEqual([
      { directions: ['2', '1', '4'], buttons: [{ ids: ['LP'], trigger: 'hold' }] },
    ])
    expect(parseMoveInput('[MP+MK]')).toEqual([
      { directions: [], buttons: [{ ids: ['MP', 'MK'], trigger: 'hold' }] },
    ])
    expect(parseMoveInput('236]P[')).toEqual([
      { directions: ['2', '3', '6'], buttons: [{ ids: ['P'], trigger: 'release' }] },
    ])
    expect(parseMoveInput(']P[')).toEqual([
      { directions: [], buttons: [{ ids: ['P'], trigger: 'release' }] },
    ])
  })

  it('gives every button of a stage its own trigger', () => {
    const mixed = [{ ids: ['B', 'D'], trigger: 'hold' }, { ids: ['A', 'C'], trigger: 'release' }]
    for (const input of [']A[+[B]+]C[+[D]', ']A+C[+[B+D]', '[B+D]+]A+C[', '[B] + ]A+C[ + [D]']) {
      expect(parseMoveInput(input), input).toEqual([{ directions: [], buttons: mixed }])
    }
    expect(parseMoveInput('[A]+[C]')).toEqual(parseMoveInput('[A+C]'))
    expect(parseMoveInput(']A[+]C[')).toEqual(parseMoveInput(']A+C['))
    expect(parseMoveInput('[4]6[LP]+MK')).toEqual([{
      directions: ['6'],
      buttons: [{ ids: ['MK'], trigger: 'press' }, { ids: ['LP'], trigger: 'hold' }],
      chargedDirection: '4',
    }])
    expect(parseMoveInput('236]A[+B')).toEqual([{
      directions: ['2', '3', '6'],
      buttons: [{ ids: ['B'], trigger: 'press' }, { ids: ['A'], trigger: 'release' }],
    }])
  })

  it('parses charges separately from the remaining motion', () => {
    expect(parseMoveInput('[4]6P')).toEqual([
      { directions: ['6'], buttons: press('P'), chargedDirection: '4' },
    ])
    expect(parseMoveInput('[4]6[LP]')).toEqual([
      { directions: ['6'], buttons: [{ ids: ['LP'], trigger: 'hold' }], chargedDirection: '4' },
    ])
    expect(parseMoveInput('[2]8KK')).toEqual([
      { directions: ['8'], buttons: press('KK'), chargedDirection: '2' },
    ])
  })

  it('rejects malformed input', () => {
    expect(() => parseMoveInput('')).toThrow('must not be empty')
    expect(() => parseMoveInput('236K >')).toThrow('must not be empty')
    expect(() => parseMoveInput('LP+')).toThrow('Invalid move input')
    expect(() => parseMoveInput('[46]LP')).toThrow('Invalid charge direction')
    expect(() => parseMoveInput('[6]')).toThrow('must include a button')
    expect(() => parseMoveInput('2P3')).toThrow('Invalid move input')
    expect(() => parseMoveInput('[214LP] > LP')).not.toThrow()
    for (const input of ['236P]', 'LP[', '[LP]P', '236[P', '[LP', 'LP]', '[LP]+', '+LP', '[LP]+]MP', ']LP[]MP[', '[6LP]+MP', 'L P']) {
      expect(() => parseMoveInput(input)).toThrow('Invalid move input')
    }
    expect(parseMoveInput('LP + LK')[0]?.buttons).toEqual(press('LP', 'LK'))
  })
})
