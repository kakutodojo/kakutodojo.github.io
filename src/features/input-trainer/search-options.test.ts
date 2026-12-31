import { describe, expect, it } from 'vitest'
import { matchesExercise, searchOptions } from './search-options'

const OPTIONS = ['Any', 'A.K.I.', 'Chun-Li', 'Dee Jay', 'Guile', 'Ryu'].map((label) => ({ id: label, label }))

describe('searchOptions', () => {
  it('ignores case, spaces, and punctuation', () => {
    const search = (query: string) => searchOptions(OPTIONS, query).map(({ label }) => label)
    expect(search('chun li')).toEqual(['Chun-Li'])
    expect(search('AKI')).toEqual(['A.K.I.'])
    expect(search('deejay')).toEqual(['Dee Jay'])
    expect(search('u')).toEqual(['Chun-Li', 'Guile', 'Ryu'])
    expect(search('')).toHaveLength(OPTIONS.length)
    expect(search('zangief')).toEqual([])
  })

  it('finds Russian names', () => {
    const options = ['Рывок вперёд', 'Рывок назад', 'Полный круг'].map((label) => ({ id: label, label }))
    expect(searchOptions(options, 'рывок').map(({ label }) => label)).toEqual(['Рывок вперёд', 'Рывок назад'])
    expect(searchOptions(options, 'полныйкруг').map(({ label }) => label)).toEqual(['Полный круг'])
  })
})

describe('matchesExercise', () => {
  const EXERCISES = [
    { name: 'Четверть круга вперёд', input: '236P' },
    { name: 'Вниз, вниз', input: '22P' },
    { name: 'Полный круг', input: '360P' },
    { name: 'Горизонтальный чардж', input: '[4]6P' },
  ]
  const search = (query: string) => EXERCISES.filter((exercise) => matchesExercise(exercise, query)).map(({ input }) => input)

  it('finds names without their exact spelling', () => {
    expect(search('вперед')).toEqual(['236P'])
    expect(search('вниз вниз')).toEqual(['22P'])
    expect(search('полныйкруг')).toEqual(['360P'])
    expect(search(' ')).toHaveLength(EXERCISES.length)
    expect(search('назад')).toEqual([])
  })

  it('keeps the symbols of an input', () => {
    expect(search('236p')).toEqual(['236P'])
    expect(search('[4]')).toEqual(['[4]6P'])
    expect(search('[')).toEqual(['[4]6P'])
    expect(search('46')).toEqual([])
  })

  it('searches the input that the drill shows', () => {
    const longCircle = { name: 'Long full circle', input: '6248P', choices: ['4268'] }
    expect(matchesExercise(longCircle, '4268p')).toBe(true)
    expect(matchesExercise(longCircle, '6248')).toBe(false)
    expect(matchesExercise({ ...longCircle, choices: ['6248', '4268'] }, '6248')).toBe(true)
  })
})
