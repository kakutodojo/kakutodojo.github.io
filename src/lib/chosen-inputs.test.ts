import { describe, expect, it } from 'vitest'
import type { DirectionPattern } from '@/engine/implementations/2d/sequence/command'
import { createChosenInputs, getInputChoices, selectButtons, writeInputChoice } from './chosen-inputs'
import { moveInputToCommand, type MoveInputCommandOptions } from './move-input-to-command'

const BUTTON_ALIASES = { P: ['LP', 'MP'], K: ['LK', 'MK'] }
const MOTIONS: NonNullable<MoveInputCommandOptions['motions']> = {
  236: { choices: ['236', '4136'], forms: [{ steps: '2 3 6' }, { steps: '4 1 3 6', buttons: ['P'], stepGapFrames: 12, direct: true }] },
  '[4]6': { choices: ['[4]6', '[1]6'] },
  6248: { choices: ['6248', '1397'], rotation: { maxFrames: 20, directionSets: ['2 4 6 789', '1 3 7 9'] } },
}
const OPTIONS: MoveInputCommandOptions = { motions: MOTIONS, buttonAliases: BUTTON_ALIASES }

function getPatterns(input: string, chosen: string[], options = OPTIONS): readonly DirectionPattern[] {
  const directions = createChosenInputs(input, chosen, options).command.stages.find((stage) => stage.directions)?.directions
  if (!directions) return []
  return 'patterns' in directions ? directions.patterns : [directions]
}

function getAccepts(pattern: DirectionPattern | undefined) {
  return pattern && 'steps' in pattern ? pattern.steps.map(({ accepts }) => accepts) : []
}

describe('chosen inputs', () => {
  it('offers only the forms that the buttons of the move can use', () => {
    expect(getInputChoices('236P', MOTIONS, BUTTON_ALIASES)).toEqual(['236', '4136'])
    expect(getInputChoices('236K', MOTIONS, BUTTON_ALIASES)).toEqual(['236'])
    expect(getInputChoices('LP', MOTIONS, BUTTON_ALIASES)).toEqual([])
  })

  it('keeps the rules of the chosen form', () => {
    expect(getPatterns('236P', ['4136'])).toMatchObject([{ direct: true, steps: [{ accepts: ['back'] }, { maxGapFrames: 12 }, { maxGapFrames: 12 }, { maxGapFrames: 12 }] }])
    expect(getPatterns('236P', ['236', '4136'])).toHaveLength(2)
  })

  it('reads only the drilled stage as chosen', () => {
    const { command } = createChosenInputs('2MK > 236P', ['2'], { ...OPTIONS, motions: { 2: { choices: ['2'] } } })
    expect(command.stages[1]).toMatchObject({ directions: { steps: [{ accepts: ['down'] }, { accepts: ['down-forward'] }, { accepts: ['forward'] }] } })
  })

  it('counts either direction of a merged charge', () => {
    const [charge, ...others] = getPatterns('[4]6P', ['[4]6', '[1]6'], { ...OPTIONS, chargeDurations: 45 })
    expect(others).toEqual([])
    expect(charge).toMatchObject({ steps: [{ accepts: ['back', 'down-back'], minHoldFrames: 45 }, { accepts: ['forward'] }] })
  })

  it('takes the equal directions of a turn from the set it is written in', () => {
    expect(getAccepts(getPatterns('6248P', ['6248'])[0])).toEqual([['forward'], ['down'], ['back'], ['up', 'up-back', 'up-forward']])
    expect(getAccepts(getPatterns('6248P', ['1397'])[0])).toEqual([['down-back'], ['down-forward'], ['up-forward'], ['up-back']])
  })

  it('refuses a choice that is not a motion', () => {
    expect(() => createChosenInputs('236P', ['66'], OPTIONS)).toThrow('A drill cannot ask for “66”.')
  })

  it('keeps only the chosen buttons', () => {
    const command = moveInputToCommand('236P', OPTIONS)
    expect(selectButtons(command, [])).toBe(command)
    expect(selectButtons(command, ['MP']).stages[0]?.buttons).toMatchObject([{ groups: [['MP']] }])
  })

  it('writes a chosen motion without corrupting button-only inputs', () => {
    expect(writeInputChoice('6248P', '4268')).toBe('4268P')
    expect(writeInputChoice('LP', '236')).toBe('LP')
  })
})
