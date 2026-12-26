import { describe, expect, it } from 'vitest'
import { DEFAULT_I18N } from '@/i18n/messages'
import { toSchemeId, type InputScheme } from '@/features/training/types'
import { findExercise, getButtonChoices, getDrillMessage, getExerciseDescription, getExerciseTitle, getPracticeSchemes, getTrainerExercises, isExerciseAvailable, type TrainerExercise } from './exercises'

const FIREBALL: TrainerExercise = { id: 'qcf-p', name: 'Quarter circle', input: '236P', description: 'A fireball.' }
const CHARGE: TrainerExercise = { id: 'charge', name: 'Charge', input: '[4]6P', chargeDurations: 45 }
const CLASSIC: InputScheme = {
  id: toSchemeId('classic'), name: 'Classic', actions: ['LP', 'MP'], bindableActions: [], defaultBindings: { default: {} }, buttonAliases: { P: ['LP', 'MP'] }, directionNotation: { neutral: '5', directions: [] },
}
const MODERN: InputScheme = { ...CLASSIC, id: toSchemeId('modern'), name: 'Modern', actions: ['L'], buttonAliases: undefined }
const RYU = { id: 'ryu', name: 'Ryu' }

describe('exercise texts', () => {
  it('put the character before the name', () => {
    expect(getExerciseTitle(FIREBALL)).toBe('Quarter circle')
    expect(getExerciseTitle({ ...FIREBALL, character: RYU })).toBe('Ryu: Quarter circle')
  })

  it('add the charge time to the description', () => {
    expect(getExerciseDescription(FIREBALL, DEFAULT_I18N)).toBe('A fireball.')
    expect(getExerciseDescription(CHARGE, DEFAULT_I18N)).toBe('The charge takes 45 frames here, and differs by character.')
    expect(getExerciseDescription({ ...CHARGE, description: 'A boom.', character: RYU }, DEFAULT_I18N)).toBe('A boom. The charge takes 45 frames.')
  })

  it('name the chosen inputs instead of the description', () => {
    expect(getDrillMessage({}, DEFAULT_I18N, '')).toMatch(/^Start the drill/)
    expect(getDrillMessage(FIREBALL, DEFAULT_I18N, '')).toMatch(/^A fireball\. Start the drill/)
    expect(getDrillMessage(FIREBALL, DEFAULT_I18N, '236', 'LP')).toMatch(/^Only 236 with LP counts\. Start the drill/)
  })
})

describe('available exercises', () => {
  it('need buttons that the scheme has', () => {
    expect(isExerciseAvailable(FIREBALL, CLASSIC)).toBe(true)
    expect(findExercise([FIREBALL], { shortName: 'Test' }, CLASSIC, 'qcf-p', DEFAULT_I18N)).toEqual({ exercise: FIREBALL })
    expect(findExercise([FIREBALL], { shortName: 'Test' }, MODERN, 'qcf-p', DEFAULT_I18N)).toEqual({ error: 'Quarter circle needs buttons that Modern does not have.' })
    expect(findExercise([], { shortName: 'Test' }, MODERN, 'qcf-p', DEFAULT_I18N)).toEqual({ error: 'Test has no such exercise for Modern.' })
  })

  it('decide which schemes have input practice', () => {
    const dash = { id: 'dash', name: 'Dash', input: '66' }
    const inputSchemes = [CLASSIC, MODERN]
    expect(getPracticeSchemes({ inputSchemes, inputExercises: [FIREBALL, dash] })).toEqual([CLASSIC])
    expect(getPracticeSchemes({ inputSchemes, inputExercises: [dash] }), 'a dash needs no buttons').toEqual([])
  })

  it('offer the buttons of an alias only when one button is pressed', () => {
    expect(getButtonChoices(FIREBALL, CLASSIC)).toEqual(['LP', 'MP'])
    expect(getButtonChoices({ input: '236P > 236P' }, CLASSIC)).toEqual([])
    expect(getButtonChoices(FIREBALL, MODERN)).toEqual([])
  })

  it('are empty for a game without any', () => {
    expect(getTrainerExercises({}, [{ ...RYU, moves: { classic: [] } }], CLASSIC)).toEqual([])
  })
})
